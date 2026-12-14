import {fetch} from '@whatwg-node/fetch'
import {GraphQLError} from 'graphql'
import {decode} from 'jsonwebtoken'
import makeAppURL from 'parabol-client/utils/makeAppURL'
import appOrigin from '../appOrigin'
import type {OAuth2Error} from '../types/custom'
import {OAuth2TokenError} from './OAuth2TokenError'

export interface OIDCIDToken {
  iss: string
  sub: string
  aud: string | string[]
  exp: number
  email?: string
  email_verified?: boolean
  name?: string
  preferred_username?: string
  picture?: string
}

interface TokenResponse {
  access_token: string
  id_token?: string
}

const invalidResponse = (message: string) =>
  new GraphQLError(message, {extensions: {code: 'INTERNAL_SERVER_ERROR'}})

const isOAuth2Error = (body: unknown): body is OAuth2Error =>
  typeof body === 'object' && body !== null && typeof (body as OAuth2Error).error === 'string'

// The ID token comes straight from the token endpoint over TLS, so per OIDC Core 3.1.3.7 checking iss, aud and exp suffices without verifying its signature
const validateIDToken = (idToken: string | undefined) => {
  const payload = idToken ? decode(idToken, {json: true}) : null
  if (!payload) throw invalidResponse('OIDC token response has no valid id_token')
  const {iss, aud, exp, sub} = payload
  const clientId = process.env.OIDC_CLIENT_ID!
  const audiences = Array.isArray(aud) ? aud : [aud]
  if (iss !== process.env.OIDC_ISSUER) throw invalidResponse(`Unexpected OIDC issuer: ${iss}`)
  if (!audiences.includes(clientId))
    throw invalidResponse('OIDC id_token is not issued for this client')
  if (!exp || exp * 1000 < Date.now()) throw invalidResponse('OIDC id_token is expired')
  if (!sub) throw invalidResponse('OIDC id_token has no sub')
  return payload as OIDCIDToken
}

const OIDCServerManager = {
  async fetchIDToken(code: string) {
    const res = await fetch(process.env.OIDC_TOKEN_ENDPOINT!, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({
        client_id: process.env.OIDC_CLIENT_ID!,
        client_secret: process.env.OIDC_CLIENT_SECRET!,
        code,
        grant_type: 'authorization_code',
        redirect_uri: makeAppURL(appOrigin, 'auth/oidc')
      }).toString()
    })
    const body: unknown = await res.json()
    if (isOAuth2Error(body)) {
      throw new OAuth2TokenError(body.error_description || body.error, body.error)
    }
    if (!res.ok) throw invalidResponse(`OIDC token endpoint answered ${res.status}`)
    return validateIDToken((body as TokenResponse).id_token)
  }
}

export default OIDCServerManager
