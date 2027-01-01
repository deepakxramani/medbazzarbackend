const { redis } = require("./redis");

function rateLimiter({
  maxRequests = 100,
  windowSeconds = 60,
  keyPrefix = "default",
} = {}) {
  return async function (req, res, next) {
    // Fail-open: if Redis is down, don't block real users
    if (!redis || redis.status !== "ready") return next();

    try {
      const ip = req.ip || req.socket.remoteAddress || "unknown";
      const key = `ratelimit:${keyPrefix}:${ip}`;

      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, windowSeconds);
      }

      res.set("X-RateLimit-Limit", String(maxRequests));
      res.set(
        "X-RateLimit-Remaining",
        String(Math.max(0, maxRequests - count)),
      );

      if (count > maxRequests) {
        const retryAfter = await redis.ttl(key);
        res.set("Retry-After", String(retryAfter));
        return res.status(429).json({
          status: false,
          message: `Too many requests. Please try again in ${retryAfter}s.`,
        });
      }

      return next();
    } catch (err) {
      console.log("Rate limiter skipped:", err.message);
      return next();
    }
  };
}

module.exports = rateLimiter;
