require("dotenv").config();
const Redis = require("ioredis");

const redis = process.env.REDIS_URL
  ? new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 1 })
  : null;

if (redis) {
  redis.on("connect", () => console.log("Redis connected!"));
  redis.on("error", (err) => console.log("Redis error:", err.message));
}

// Safely READ from Redis (returns null if Redis is down)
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

// Safely SAVE to Redis (does nothing if Redis is down)
async function safeSet(key, value, ttlSeconds = 300) {
  if (!redis || redis.status !== "ready") return;
  try {
    await redis.set(key, JSON.stringify(value), "EX", ttlSeconds);
  } catch (err) {
    console.log("Cache write skipped:", err.message);
  }
}

// Safely DELETE from Redis (does nothing if Redis is down)
async function safeDel(key) {
  if (!redis || redis.status !== "ready") return;
  try {
    await redis.del(key);
  } catch (err) {
    console.log("Cache delete skipped:", err.message);
  }
}

module.exports = { redis, safeGet, safeSet, safeDel };
