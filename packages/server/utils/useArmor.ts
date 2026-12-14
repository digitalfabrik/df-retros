import {costLimitRule} from '@escape.tech/graphql-armor-cost-limit'
import {maxAliasesRule} from '@escape.tech/graphql-armor-max-aliases'
import {maxDepthRule} from '@escape.tech/graphql-armor-max-depth'
import {maxDirectivesRule} from '@escape.tech/graphql-armor-max-directives'
import {MaxTokensParserWLexer} from '@escape.tech/graphql-armor-max-tokens'
import {GraphQLError, print, Source} from 'graphql'
import {ParseOptions} from 'graphql/language/parser'
import type {GraphQLParams, Plugin} from 'graphql-yoga'
import type {DataLoaderWorker} from '../graphql/graphql'
import type {Tierenum} from '../postgres/types/pg'
import type {ServerContext} from '../yoga'
import {getUserId} from './authorization'
import {BoundedCache} from './BoundedCache'
import incrementSlidingWindow from './incrementSlidingWindow'
import {Logger} from './Logger'

const queryCostCache = new BoundedCache<string, number>(100)

const burstLimits = {
  enterprise: 500_000,
  team: 50_000,
  starter: 500
} satisfies Record<Tierenum, number>

const sessionLimits = {
  enterprise: 5_000_000,
  team: 500_000,
  starter: 5_000
} satisfies Record<Tierenum, number>
export function parseWithTokenLimit(source: string | Source, options?: ParseOptions) {
  const parser = new MaxTokensParserWLexer(source, {...options, n: 1000})
  return parser.parseDocument()
}

const checkUsage = async (userId: string, cost: number) => {
  const {liveBuckets, currentBucket, currentBucketTs, bucketSize, windowSize} =
    await incrementSlidingWindow(`adhocGQL:${userId}`, Math.round(cost))
  let totalCost = 0
  for (const bucketCost of Object.values(liveBuckets)) {
    totalCost += bucketCost
  }

  const burstReset = currentBucketTs + bucketSize
  const bucketKeys = Object.keys(liveBuckets).map(Number)
  const oldestBucketTs = bucketKeys.length > 0 ? Math.min(...bucketKeys) : currentBucketTs
  const sessionReset = oldestBucketTs + windowSize

  return {
    lastHour: totalCost,
    lastMinute: liveBuckets[currentBucket]!,
    burstReset,
    sessionReset
  }
}

export const useArmor = (): Plugin<ServerContext & {dataLoader: DataLoaderWorker}> => {
  return {
    onParams({params, context}) {
      const {docId} = params as GraphQLParams & {docId?: string}
      // set the docId so we know which are persisted (i.e. trusted)
      ;(context as ServerContext).docId = docId
    },
    onParse({setParseFn, context}) {
      const {authToken, docId} = context
      const isSuperUser = authToken?.rol === 'su'
      if (!docId && !isSuperUser) {
        setParseFn(parseWithTokenLimit)
      }
    },
    onValidate({addValidationRule, context, params, extendContext}) {
      const {authToken, docId} = context
      const isSuperUser = authToken?.rol === 'su'
      if (!docId && !isSuperUser) {
        addValidationRule(
          costLimitRule({
            onAccept: [
              (_ctx, {n: apiCost}) => {
                const queryStr = print(params.documentAST)
                queryCostCache.set(queryStr, apiCost)
                // extend context so we don't have to print the AST twice
                extendContext({apiCost})
              }
            ]
          })
        )
        addValidationRule(maxAliasesRule())
        addValidationRule(
          maxDepthRule({
            n: 12
          })
        )
        addValidationRule(maxDirectivesRule())
      }
    },
    async onExecute({args, context}) {
      const {apiCost: contextCost, dataLoader, authToken, docId} = context
      const authTokenRole = authToken?.rol
      const isSuperUser = authTokenRole === 'su'
      if (docId || isSuperUser) return
      const apiCost = contextCost || queryCostCache.get(print(args.document))
      if (!apiCost) {
        if (apiCost === 0) return
        // can remove after 5/20/26 to provide a decent test window
        Logger.error('API Cost for adhoc query not determined')
        throw new GraphQLError('API Cost for adhoc query not determined', {
          extensions: {code: 'INTERNAL_SERVER_ERROR'}
        })
      }
      const viewerId = getUserId(authToken)
      if (!viewerId)
        throw new GraphQLError('No auth token for PAT', {extensions: {code: 'UNAUTHENTICATED'}})
      const [tier, usage] = await Promise.all([
        dataLoader.get('highestTierForUserId').load(viewerId),
        checkUsage(viewerId, apiCost)
      ])
      const burstQuota = burstLimits[tier]
      const sessionQuota = sessionLimits[tier]
      const {lastHour, lastMinute, burstReset, sessionReset} = usage
      const isBurstExceeded = lastMinute > burstQuota
      const isSessionExceeded = lastHour > sessionQuota
      if (isBurstExceeded || isSessionExceeded) {
        const [limit, remaining, reset] = isBurstExceeded
          ? [burstQuota, 0, burstReset]
          : [sessionQuota, 0, sessionReset]
        const now = Math.floor(Date.now() / 1000)
        throw new GraphQLError('429 Too Many Requests', {
          extensions: {
            code: 'TOO_MANY_REQUESTS',
            http: {
              status: 429,
              headers: {
                'X-RateLimit-Limit': String(limit),
                'X-RateLimit-Remaining': String(remaining),
                'X-RateLimit-Reset': String(reset),
                'Retry-After': String(reset - now)
              }
            }
          }
        })
      }
    }
  }
}
