import {fetch} from '@whatwg-node/fetch'
import {sign} from 'jsonwebtoken'
import {isDeadGrant} from '../OAuth2TokenError'
import OIDCServerManager from '../OIDCServerManager'

jest.mock('@whatwg-node/fetch', () => ({fetch: jest.fn()}))
const tokenEndpoint = jest.mocked(fetch)

const ISSUER = 'https://keycloak.example.com/realms/test'
const CLIENT_ID = 'retrofabrik'

beforeAll(() => {
  process.env.OIDC_ISSUER = ISSUER
  process.env.OIDC_CLIENT_ID = CLIENT_ID
  process.env.OIDC_TOKEN_ENDPOINT = `${ISSUER}/protocol/openid-connect/token`
})

const answer = (status: number, body: object) =>
  tokenEndpoint.mockResolvedValue(
    new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json'}})
  )

const idToken = (claims: object) =>
  sign({iss: ISSUER, aud: CLIENT_ID, sub: 'user-1', email: 'a@example.com', ...claims}, 'secret', {
    expiresIn: 300
  })

test('returns the claims of a valid id_token', async () => {
  answer(200, {access_token: 'at', id_token: idToken({name: 'Ada'})})
  const claims = await OIDCServerManager.fetchIDToken('code')
  expect(claims).toMatchObject({sub: 'user-1', email: 'a@example.com', name: 'Ada'})
  const [, init] = tokenEndpoint.mock.calls[0]!
  expect(String(init?.body)).toContain('grant_type=authorization_code')
})

test('accepts an audience array that contains the client', async () => {
  answer(200, {access_token: 'at', id_token: idToken({aud: ['account', CLIENT_ID]})})
  await expect(OIDCServerManager.fetchIDToken('code')).resolves.toMatchObject({sub: 'user-1'})
})

test.each([
  ['another issuer', {iss: 'https://evil.example.com'}],
  ['another audience', {aud: 'other-client'}]
])('rejects an id_token from %s', async (_label, claims) => {
  answer(200, {access_token: 'at', id_token: idToken(claims)})
  await expect(OIDCServerManager.fetchIDToken('code')).rejects.toMatchObject({
    extensions: {code: 'INTERNAL_SERVER_ERROR'}
  })
})

test('marks a refused code as a dead grant', async () => {
  answer(400, {error: 'invalid_grant', error_description: 'Code not valid'})
  const error = await OIDCServerManager.fetchIDToken('code').catch((e: unknown) => e)
  expect(isDeadGrant(error)).toBe(true)
})
