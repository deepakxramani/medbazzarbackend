const jwt = require('jsonwebtoken');

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

function verifyToken(req, res) {
  if (!process.env.JWT_SECRET) {
    res.status(503).json({
      status: false,
      message: 'Authentication secret is not configured on the server.',
    });
    return null;
  }

  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      status: false,
      message: 'Authentication required. Please sign in.',
    });
    return null;
  }

  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    const expired = err.name === 'TokenExpiredError';
    res.status(401).json({
      status: false,
      message: expired
        ? 'Your session has expired. Please sign in again.'
        : 'Invalid authentication token.',
    });
    return null;
  }
}

/**
 * Requires any valid logged-in JWT (user or admin).
 */
function requireAuth(req, res, next) {
  const payload = verifyToken(req, res);
  if (!payload) return;
  req.user = payload;
  return next();
}

/**
 * Requires a valid JWT with role === 'admin'.
 */
function requireAdmin(req, res, next) {
  const payload = verifyToken(req, res);
  if (!payload) return;
  if (payload.role !== 'admin') {
    return res.status(403).json({
      status: false,
      message: 'Forbidden: Admin access required.',
    });
  }
  req.user = payload;
  return next();
}

module.exports = { requireAuth, requireAdmin };
