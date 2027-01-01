const pool = require('./pool');

function ensurePool(res) {
  if (!pool) {
    res.status(503).json({
      status: false,
      message: 'Database service is unavailable. Please try again later.',
    });
    return false;
  }
  return true;
}

function handleDbError(res, error, context = 'DB Query') {
  console.error(`[${context}] DB Error:`, error?.code || error?.message || error);
  res.status(500).json({
    status: false,
    message: 'Server Error: Please contact the database administrator.',
  });
}

function handleServerError(res, error, context = 'Route') {
  console.error(`[${context}] Server Error:`, error?.message || error);
  res.status(500).json({
    status: false,
    message: 'Server Error: Please contact the server administrator.',
  });
}

module.exports = { ensurePool, handleDbError, handleServerError };
