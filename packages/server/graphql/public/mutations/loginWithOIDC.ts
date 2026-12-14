import {GraphQLError} from 'graphql'
import {AuthIdentityTypeEnum} from '../../../../client/types/constEnums'
import AuthIdentityOIDC from '../../../database/types/AuthIdentityOIDC'
import AuthToken from '../../../database/types/AuthToken'
import User from '../../../database/types/User'
import generateUID from '../../../generateUID'
import {logins} from '../../../metricsHandler'
import {USER_PREFERRED_NAME_LIMIT} from '../../../postgres/constants'
import {getUserByEmail} from '../../../postgres/queries/getUsersByEmails'
import updateUser from '../../../postgres/queries/updateUser'
import {setAuthCookie} from '../../../utils/authCookie'
import getSAMLURLFromEmail from '../../../utils/getSAMLURLFromEmail'
import {isDeadGrant} from '../../../utils/OAuth2TokenError'
import OIDCServerManager from '../../../utils/OIDCServerManager'
import bootstrapNewUser from '../../mutations/helpers/bootstrapNewUser'
import {generateIdenticon} from '../../private/mutations/helpers/generateIdenticon'
import type {MutationResolvers} from '../resolverTypes'
import userErrorResult from './helpers/userErrorResult'

const loginWithOIDC: MutationResolvers['loginWithOIDC'] = async (
  _source,
  {code, invitationToken, pseudoId},
  context
) => {
  const {dataLoader} = context
  const idToken = await OIDCServerManager.fetchIDToken(code).catch((error: unknown) => {
    if (!isDeadGrant(error)) throw error
    throw new GraphQLError(
      'The identity provider did not accept this sign-in. Please sign in again',
      {
        extensions: {code: 'UNAUTHENTICATED'}
      }
    )
  })
  const {sub, name, preferred_username, picture, email_verified} = idToken
  if (!idToken.email) {
    throw new GraphQLError('No email in OIDC token. Request the email scope', {
      extensions: {code: 'BAD_USER_INPUT'}
    })
  }
  const email = idToken.email.toLowerCase()
  if (email.length > USER_PREFERRED_NAME_LIMIT) {
    return userErrorResult('EMAIL_INVALID', 'Email is too long')
  }
  const isEmailVerified = email_verified !== false

  const [existingUser, samlURL] = await Promise.all([
    getUserByEmail(email),
    getSAMLURLFromEmail(email, dataLoader, false)
  ])
  if (samlURL) {
    return userErrorResult('SIGN_IN_WITH_SSO', 'Your organization requires you to login with SSO')
  }
  if (existingUser) {
    const {id: viewerId, identities, rol} = existingUser
    const oidcIdentity = identities.find((identity) => identity.type === AuthIdentityTypeEnum.OIDC)
    if (!oidcIdentity) {
      const [bestIdentity] = identities
      // the existing account could belong to a squatter. If it's theirs, they need to verify the email
      if (bestIdentity && !bestIdentity.isEmailVerified) {
        if (bestIdentity.type === AuthIdentityTypeEnum.LOCAL) {
          return userErrorResult('SIGN_IN_WITH_PASSWORD', 'Try logging in with email and password')
        }
        throw new GraphQLError(`Unknown identity type: ${bestIdentity.type}`, {
          extensions: {code: 'INTERNAL_SERVER_ERROR'}
        })
      }
      identities.push(new AuthIdentityOIDC({id: sub, isEmailVerified})) // mutative
      await updateUser({identities: identities.map((id) => JSON.stringify(id))}, viewerId)
    }
    const tms = await dataLoader.get('teamIdsByUserId').load(viewerId)
    context.authToken = new AuthToken({sub: viewerId, rol, tms})
    setAuthCookie(context, context.authToken)
    logins.inc({method: 'oidc'})
    return {
      userId: viewerId,
      role: context.authToken.rol,
      isNewUser: false
    }
  }

  const userId = `oidc|${generateUID()}`
  const nickname = name || preferred_username || email.substring(0, email.indexOf('@'))
  const preferredName = nickname.length === 1 ? nickname.repeat(2) : nickname
  const newUser = new User({
    id: userId,
    preferredName,
    picture: picture || (await generateIdenticon(userId, preferredName)),
    email,
    identities: [new AuthIdentityOIDC({id: sub, isEmailVerified})],
    pseudoId
  })
  context.authToken = await bootstrapNewUser(newUser, !invitationToken, dataLoader)
  setAuthCookie(context, context.authToken)
  logins.inc({method: 'oidc'})
  return {
    userId,
    role: context.authToken.rol,
    isNewUser: true
  }
}

export default loginWithOIDC
