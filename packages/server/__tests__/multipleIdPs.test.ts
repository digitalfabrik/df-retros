import getKysely from '../postgres/getKysely'
import {
  createOrgAdmin,
  getTestDomain,
  getTestEmail,
  HOST,
  PROTOCOL,
  sendIntranet,
  sendPublic
} from './common'

const verifyDomain = (slug: string, domain: string, orgId: string) =>
  sendIntranet({
    query: `
      mutation VerifyDomain($slug: ID!, $addDomains: [ID!], $orgId: ID!) {
        verifyDomain(slug: $slug, addDomains: $addDomains, orgId: $orgId) {
          ... on ErrorPayload {
            error {
              message
            }
          }
          ... on VerifyDomainSuccess {
            saml {
              id
            }
          }
        }
      }
    `,
    variables: {slug, addDomains: [domain], orgId}
  })

const querySAMLs = (orgId: string, cookie: string) =>
  sendPublic({
    query: `
      query SAMLs($orgId: ID!) {
        viewer {
          organization(orgId: $orgId) {
            id
            samls {
              id
              domains
              metadataURL
            }
          }
        }
      }
    `,
    variables: {orgId},
    cookie
  })

const setupOrgWithTwoIdPs = async (adminDomain?: string) => {
  const parentDomain = getTestDomain()
  const subsidiaryDomain = getTestDomain()
  const {
    orgId,
    cookie,
    userId: adminId
  } = await createOrgAdmin(getTestEmail(adminDomain ?? parentDomain))
  await getKysely()
    .updateTable('Organization')
    .set({tier: 'enterprise'})
    .where('id', '=', orgId)
    .execute()
  const parentSlug = parentDomain.split('.')[0]!
  const subsidiarySlug = subsidiaryDomain.split('.')[0]!
  expect(await verifyDomain(parentSlug, parentDomain, orgId)).toMatchObject({
    data: {verifyDomain: {saml: {id: parentSlug}}}
  })
  expect(await verifyDomain(subsidiarySlug, subsidiaryDomain, orgId)).toMatchObject({
    data: {verifyDomain: {saml: {id: subsidiarySlug}}}
  })
  return {orgId, cookie, adminId, parentSlug, parentDomain, subsidiarySlug, subsidiaryDomain}
}

test('an organization can own multiple identity providers', async () => {
  const {orgId, cookie, parentSlug, parentDomain, subsidiarySlug, subsidiaryDomain} =
    await setupOrgWithTwoIdPs()
  const res = await querySAMLs(orgId, cookie)
  expect(res.data.viewer.organization.samls).toEqual([
    {id: parentSlug, domains: [parentDomain], metadataURL: null},
    {
      id: subsidiarySlug,
      domains: [subsidiaryDomain],
      metadataURL: null
    }
  ])
})

test('non-enterprise orgs get null samls without losing the organization', async () => {
  const {orgId, cookie} = await createOrgAdmin(getTestEmail(getTestDomain()))
  const res = await querySAMLs(orgId, cookie)
  expect(res.data.viewer.organization).toMatchObject({id: orgId, samls: null})
})

test('per-IdP metadata files are publicly fetchable by the metadata fetcher', async () => {
  const res = await fetch(
    `${PROTOCOL}://${HOST}/assets/Organization/someOrg/idpMetadata/someSlug.xml`,
    {redirect: 'manual'}
  )
  expect(res.status).toBe(307)
})

const DISCONNECT_SAML = `
  mutation DisconnectSAML($samlId: ID!) {
    disconnectSAML(samlId: $samlId) {
      saml {
        id
        domains
        metadataURL
      }
    }
  }
`

test('disconnecting one identity provider leaves its domains and its sibling intact', async () => {
  const {cookie, parentSlug, subsidiarySlug, subsidiaryDomain} = await setupOrgWithTwoIdPs()
  const pg = getKysely()
  await pg
    .updateTable('SAML')
    .set({
      metadata: '<EntityDescriptor/>',
      metadataURL: 'https://idp.example.com/metadata',
      scimAuthenticationType: 'bearerToken',
      scimBearerToken: 'token'
    })
    .where('id', 'in', [parentSlug, subsidiarySlug])
    .execute()

  const res = await sendPublic({
    query: DISCONNECT_SAML,
    variables: {samlId: subsidiarySlug},
    cookie
  })
  expect(res.data.disconnectSAML.saml).toEqual({
    id: subsidiarySlug,
    domains: [subsidiaryDomain],
    metadataURL: null
  })

  const rows = await pg
    .selectFrom('SAML')
    .select(['id', 'metadata', 'metadataURL', 'scimBearerToken'])
    .where('id', 'in', [parentSlug, subsidiarySlug])
    .execute()
  expect(rows.find(({id}) => id === parentSlug)).toMatchObject({
    metadataURL: 'https://idp.example.com/metadata',
    scimBearerToken: 'token'
  })
  expect(rows.find(({id}) => id === subsidiarySlug)).toMatchObject({
    metadata: null,
    metadataURL: null,
    scimBearerToken: null
  })
})

test("an org admin cannot disconnect another org's identity provider", async () => {
  const {subsidiarySlug} = await setupOrgWithTwoIdPs()
  await getKysely()
    .updateTable('SAML')
    .set({metadataURL: 'https://idp.example.com/metadata'})
    .where('id', '=', subsidiarySlug)
    .execute()
  const {cookie: outsiderCookie} = await createOrgAdmin(getTestEmail(getTestDomain()))
  const res = await sendPublic({
    query: DISCONNECT_SAML,
    variables: {samlId: subsidiarySlug},
    cookie: outsiderCookie
  })
  expect(res.errors).toMatchObject([{message: 'Viewer is not on Organization'}])
  const row = await getKysely()
    .selectFrom('SAML')
    .select('metadataURL')
    .where('id', '=', subsidiarySlug)
    .executeTakeFirstOrThrow()
  expect(row.metadataURL).toBe('https://idp.example.com/metadata')
})

test('downgrading to Starter disconnects every identity provider and revokes its SCIM credentials', async () => {
  const {orgId, parentSlug, subsidiarySlug} = await setupOrgWithTwoIdPs()
  const pg = getKysely()
  await pg
    .updateTable('SAML')
    .set({
      metadata: '<EntityDescriptor/>',
      metadataURL: 'https://idp.example.com/metadata',
      scimAuthenticationType: 'bearerToken',
      scimBearerToken: 'token'
    })
    .where('id', 'in', [parentSlug, subsidiarySlug])
    .execute()

  const res = await sendIntranet({
    query: `
      mutation DowngradeToStarter($orgId: ID!) {
        downgradeToStarter(orgId: $orgId) {
          error {
            message
          }
          organization {
            billingTier
          }
        }
      }
    `,
    variables: {orgId}
  })
  expect(res.data.downgradeToStarter).toEqual({error: null, organization: {billingTier: 'starter'}})

  const rows = await pg
    .selectFrom('SAML')
    .select(['metadata', 'metadataURL', 'scimAuthenticationType', 'scimBearerToken'])
    .where('id', 'in', [parentSlug, subsidiarySlug])
    .execute()
  expect(rows).toEqual([
    {metadata: null, metadataURL: null, scimAuthenticationType: null, scimBearerToken: null},
    {metadata: null, metadataURL: null, scimAuthenticationType: null, scimBearerToken: null}
  ])
})

test('an orphan identity provider cannot be disconnected', async () => {
  const {cookie, subsidiarySlug} = await setupOrgWithTwoIdPs()
  await getKysely()
    .updateTable('SAML')
    .set({orgId: null, metadataURL: 'https://idp.example.com/metadata'})
    .where('id', '=', subsidiarySlug)
    .execute()
  const res = await sendPublic({
    query: DISCONNECT_SAML,
    variables: {samlId: subsidiarySlug},
    cookie
  })
  expect(res.errors).toMatchObject([{message: 'Organization not found'}])
  const row = await getKysely()
    .selectFrom('SAML')
    .select('metadataURL')
    .where('id', '=', subsidiarySlug)
    .executeTakeFirstOrThrow()
  expect(row.metadataURL).toBe('https://idp.example.com/metadata')
})

const UPLOAD_IDP_METADATA = `
  mutation UploadIdPMetadata($file: File!, $samlId: ID!) {
    uploadIdPMetadata(file: $file, samlId: $samlId) {
      url
    }
  }
`

const uploadMetadata = (samlId: string, cookie: string, type = 'text/xml') =>
  sendPublic({
    query: UPLOAD_IDP_METADATA,
    variables: {file: null, samlId},
    uploadables: {
      file: new File([`<EntityDescriptor entityID="${samlId}"/>`], 'metadata.xml', {type})
    },
    cookie
  })

test('each identity provider uploads its metadata file to its own URL', async () => {
  const {orgId, cookie, parentSlug, subsidiarySlug} = await setupOrgWithTwoIdPs()
  const parentUpload = await uploadMetadata(parentSlug, cookie)
  const subsidiaryUpload = await uploadMetadata(subsidiarySlug, cookie)
  const assetURL = (slug: string) =>
    `${PROTOCOL}://${HOST}/assets/Organization/${orgId}/idpMetadata/${slug}.xml`
  expect(parentUpload.data.uploadIdPMetadata.url).toBe(assetURL(parentSlug))
  expect(subsidiaryUpload.data.uploadIdPMetadata.url).toBe(assetURL(subsidiarySlug))
  const fetched = await fetch(assetURL(subsidiarySlug), {redirect: 'manual'})
  expect(fetched.status).toBe(307)
})

test("an org admin cannot upload metadata for another org's identity provider", async () => {
  const {subsidiarySlug} = await setupOrgWithTwoIdPs()
  const {cookie: outsiderCookie} = await createOrgAdmin(getTestEmail(getTestDomain()))
  const res = await uploadMetadata(subsidiarySlug, outsiderCookie)
  expect(res.errors).toMatchObject([{message: 'Viewer is not on Organization'}])
})

test('a metadata file that is not XML is rejected with a GraphQL error', async () => {
  const {cookie, parentSlug} = await setupOrgWithTwoIdPs()
  const res = await uploadMetadata(parentSlug, cookie, 'text/plain')
  expect(res.errors).toMatchObject([{message: 'file must be XML'}])
})
