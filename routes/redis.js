require("dotenv").config();
const Redis = require("ioredis");

const inFlight = new Map();

const redis =
  process.env.REDIS_URL && process.env.NODE_ENV !== "test"
    ? new Redis(process.env.REDIS_URL, {
        maxRetriesPerRequest: 1,
        connectTimeout: 5000,
        retryStrategy(times) {
          return Math.min(times * 500, 5000);
        },
      })
    : null;

if (redis) {
  redis.on("connect", () => console.log("Redis connected!"));
  redis.on("error", (err) => console.log("Redis error:", err.message));
}

// Safely READ from Redis (fail-open: returns null if Redis is down)
async function safeGet(key) {
  if (!redis || redis.status !== "ready") return null;
  try {
    const raw = await redis.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.log("Cache read skipped:", err.message);
    return null;
  }
}

// Safely SAVE to Redis (fail-open: no-op if Redis is down)
async function safeSet(key, value, ttlSeconds = 300) {
  if (!redis || redis.status !== "ready") return;
  try {
    await redis.set(key, JSON.stringify(value), "EX", ttlSeconds);
  } catch (err) {
    console.log("Cache write skipped:", err.message);
  }
}

// Safely DELETE a single key from Redis
async function safeDel(key) {
  if (!redis || redis.status !== "ready") return;
  try {
    await redis.del(key);
  } catch (err) {
    console.log("Cache delete skipped:", err.message);
  }
}

// Non-blocking prefix invalidation using SCAN + UNLINK (never uses blocking KEYS *)
async function safeDelPrefix(prefix) {
  if (!redis || redis.status !== "ready") return;
  try {
    let cursor = "0";
    do {
      const [nextCursor, keys] = await redis.scan(
        cursor,
        "MATCH",
        `${prefix}*`,
        "COUNT",
        100,
      );
      cursor = nextCursor;
      if (keys.length > 0) {
        await redis.unlink(...keys);
      }
    } while (cursor !== "0");
  } catch (err) {
    console.log("Cache prefix invalidation skipped:", err.message);
  }
}

/**
 * Cache-aside helper with single-flight stampede protection.
 * Returns { data, cacheStatus: 'HIT' | 'MISS' | 'BYPASS' }.
 */
async function getOrSetCache(key, ttlSeconds, fetcher) {
  if (!redis || redis.status !== "ready") {
    const data = await fetcher();
    return { data, cacheStatus: "BYPASS" };
  }

  const cached = await safeGet(key);
  if (cached !== null) {
    return { data: cached, cacheStatus: "HIT" };
  }

  if (inFlight.has(key)) {
    const data = await inFlight.get(key);
    return { data, cacheStatus: "MISS" };
  }

  const promise = (async () => {
    try {
      const data = await fetcher();
      await safeSet(key, data, ttlSeconds);
      return data;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, promise);
  const data = await promise;
  return { data, cacheStatus: "MISS" };
}

async function checkRedisHealth() {
  if (!redis) return { status: "disabled" };
  if (redis.status !== "ready") {
    return { status: "disconnected", state: redis.status };
  }
  try {
    const pong = await redis.ping();
    return { status: pong === "PONG" ? "connected" : "disconnected" };
  } catch (err) {
    return { status: "disconnected", code: err.code || "REDIS_ERROR" };
  }
}

module.exports = {
  redis,
  safeGet,
  safeSet,
  safeDel,
  safeDelPrefix,
  getOrSetCache,
  checkRedisHealth,
};
