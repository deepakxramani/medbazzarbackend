require('dotenv').config();
const mysql = require('mysql2');

let pool = null;

if (process.env.NODE_ENV !== 'test') {
  const useSsl = process.env.DB_SSL !== 'false';
  const dbConfig = {
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
    port: Number(process.env.DB_PORT) || 3306,
    waitForConnections: true,
    connectionLimit: 10,
    maxIdle: 10,
    idleTimeout: 60000,
    queueLimit: 0,
    connectTimeout: 15000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    ...(useSsl
      ? {
          ssl: {
            minVersion: 'TLSv1.2',
            rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
          },
        }
      : {}),
  };

  pool = mysql.createPool(dbConfig);

  // Verify initial connectivity without crashing the process on transient errors
  pool.getConnection((err, connection) => {
    if (err) {
      console.error('DB Initial Connection Failed:', err.code || err.message);
    } else {
      console.log('DB Pool Connected');
      connection.release();
    }
  });
} else {
  console.log('Skipping DB connection in test environment');
}

function checkDbHealth() {
  return new Promise((resolve) => {
    if (!pool) {
      resolve({ connected: false, code: 'NO_POOL' });
      return;
    }
    pool.query('SELECT 1 AS ok', (err) => {
      if (err) {
        resolve({ connected: false, code: err.code || 'DB_ERROR' });
      } else {
        resolve({ connected: true });
      }
    });
  });
}

pool = pool || null;
if (pool) {
  pool.checkDbHealth = checkDbHealth;
}

module.exports = pool;
module.exports.checkDbHealth = checkDbHealth;
