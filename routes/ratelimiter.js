const { redis } = require("./redis");

function rateLimiter({ maxRequests = 10, windowSeconds = 60 } = {}) {
  return async function (req, res, next) {
    // Fail-open: if Redis is down, don't block real users!
    if (!redis || redis.status !== "ready") return next();

    try {
      const ip = req.ip || req.socket.remoteAddress || "unknown";
      const key = `ratelimit:${ip}`;

      // 1. Add +1 to this IP's counter in Redis
      const count = await redis.incr(key);

      // 2. First request? Start the countdown timer
      if (count === 1) {
        await redis.expire(key, windowSeconds);
      }

      // 3. Tell the caller how many requests are left (standard header!)
      res.set("X-RateLimit-Limit", String(maxRequests));
      res.set(
        "X-RateLimit-Remaining",
        String(Math.max(0, maxRequests - count)),
      );

      // 4. Over the limit -> block with HTTP 429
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
      return next(); // fail-open
    }
  };
}

module.exports = rateLimiter;
