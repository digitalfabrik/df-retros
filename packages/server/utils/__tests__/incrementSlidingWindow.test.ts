import getRedis from '../getRedis'
import incrementSlidingWindow, {getLiveBuckets} from '../incrementSlidingWindow'

afterAll(async () => {
  await getRedis().quit()
})

test('keeps buckets from the last hour and marks older ones as stale', () => {
  const now = 1_800_000_000
  const {liveBuckets, staleFields} = getLiveBuckets(
    {
      [now - 60]: '3',
      [now - 3540]: '2',
      [now - 3600]: '5',
      [now - 7200]: '7'
    },
    now
  )
  expect(liveBuckets).toEqual({[now - 60]: 3, [now - 3540]: 2})
  expect(staleFields.sort()).toEqual([String(now - 7200), String(now - 3600)].sort())
})

test('returns nothing for an empty hash', () => {
  expect(getLiveBuckets({}, 1_800_000_000)).toEqual({liveBuckets: {}, staleFields: []})
})

test('adds up increments and drops buckets older than an hour', async () => {
  const key = `incrementSlidingWindowTest:${Date.now()}`
  const redis = getRedis()
  const staleBucket = String(Math.floor(Date.now() / 1000) - 7200)
  await redis.hset(key, staleBucket, 99)
  await incrementSlidingWindow(key, 2)
  const {liveBuckets} = await incrementSlidingWindow(key, 3)
  const total = Object.values(liveBuckets).reduce((sum, count) => sum + count, 0)
  expect(total).toBe(5)
  expect(await redis.hexists(key, staleBucket)).toBe(0)
  expect(await redis.ttl(key)).toBeGreaterThan(3600)
  await redis.del(key)
})
