import getRedis, {type RedisPipelineResponse} from './getRedis'

const BUCKET_SIZE = 60
const WINDOW_SIZE = 3600

export const getLiveBuckets = (storedBuckets: Record<string, string>, now: number) => {
  const oldestLiveBucketTs = now - WINDOW_SIZE
  const liveBuckets: Record<string, number> = {}
  const staleFields: string[] = []
  for (const [bucketTs, count] of Object.entries(storedBuckets)) {
    if (Number(bucketTs) > oldestLiveBucketTs) {
      liveBuckets[bucketTs] = parseInt(count, 10)
    } else {
      staleFields.push(bucketTs)
    }
  }
  return {liveBuckets, staleFields}
}

// Counts per 1-minute bucket over a 1-hour window in a hash. Runs on any Redis/Valkey version, unlike HEXPIRE (Redis 7.4+, Valkey 9+)
const incrementSlidingWindow = async (key: string, amount: number) => {
  const now = Math.floor(Date.now() / 1000)
  const currentBucketTs = Math.floor(now / BUCKET_SIZE) * BUCKET_SIZE
  const currentBucket = currentBucketTs.toString()
  const redis = getRedis()
  const results = (await redis
    .multi()
    .hincrby(key, currentBucket, amount)
    .hgetall(key)
    .expire(key, WINDOW_SIZE + BUCKET_SIZE)
    .exec()) as [
    RedisPipelineResponse<number>,
    RedisPipelineResponse<Record<string, string>>,
    RedisPipelineResponse<number>
  ]
  const {liveBuckets, staleFields} = getLiveBuckets(results?.[1]?.[1] || {}, now)
  if (staleFields.length > 0) {
    await redis.hdel(key, ...staleFields)
  }
  return {
    liveBuckets,
    currentBucket,
    currentBucketTs,
    bucketSize: BUCKET_SIZE,
    windowSize: WINDOW_SIZE
  }
}

export default incrementSlidingWindow
