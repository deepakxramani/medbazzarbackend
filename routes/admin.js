const express = require('express');
const router = express.Router();
const pool = require('./pool');
const { ensurePool, handleDbError, handleServerError } = require('./helpers');

router.post('/check_admin_login', function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const { emailid, password } = req.body || {};
    if (!emailid || !password) {
      return res.status(400).json({
        status: false,
        message: 'Email and password are required.',
      });
    }

    pool.query(
      'SELECT adminname, emailid, mobileno, picture FROM admins WHERE emailid = ? AND password = ? LIMIT 1',
      [emailid.trim(), password],
      function (error, result) {
        if (error) return handleDbError(res, error, 'admin/check_admin_login');
        if (result.length === 1) {
          return res.status(200).json({
            status: true,
            data: {
              adminname: result[0].adminname,
              emailid: result[0].emailid,
              mobileno: result[0].mobileno,
              picture: result[0].picture,
            },
            message: 'Success',
          });
        }
        return res.status(200).json({
          status: false,
          message: 'Invalid email or password.',
        });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'admin/check_admin_login');
  }
});

module.exports = router;
