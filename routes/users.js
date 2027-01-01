const express = require('express');
const router = express.Router();
const pool = require('./pool');
const upload = require('./multer');
const { ensurePool, handleDbError, handleServerError } = require('./helpers');
const { requireAuth } = require('./authMiddleware');

router.get('/', function (req, res) {
  res.status(200).json({ status: true, message: 'Users API ready' });
});

router.post('/submit_user', requireAuth, function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const { mobileno = '', emailid = '', username = '', address = '' } = req.body || {};
    if (!mobileno && !emailid) {
      return res.status(400).json({
        status: false,
        message: 'Mobile number or email address is required.',
      });
    }

    const checkSql = mobileno
      ? 'SELECT userid FROM userdata WHERE mobileno = ? LIMIT 1'
      : 'SELECT userid FROM userdata WHERE emailid = ? LIMIT 1';
    const checkParam = mobileno || emailid;

    pool.query(checkSql, [checkParam], function (checkErr, existing) {
      if (checkErr) return handleDbError(res, checkErr, 'users/submit_user:check');
      if (existing.length > 0) {
        return res.status(200).json({
          status: false,
          message: 'An account with these details already exists.',
        });
      }

      pool.query(
        'INSERT INTO userdata (mobileno, emailid, username, address) VALUES (?, ?, ?, ?)',
        [mobileno, emailid, username, address],
        function (error, result) {
          if (error) return handleDbError(res, error, 'users/submit_user:insert');
          return res.status(200).json({
            status: true,
            message: 'User registered successfully.',
            data: { userid: result.insertId, mobileno, emailid, username, address },
          });
        },
      );
    });
  } catch (e) {
    return handleServerError(res, e, 'users/submit_user');
  }
});

router.post('/edit_user_data', requireAuth, function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const { username = '', emailid = '', address = '', mobileno = '', email = '' } = req.body || {};
    const targetEmail = emailid || email;

    if (!mobileno && !targetEmail) {
      return res.status(400).json({
        status: false,
        message: 'mobileno or emailid is required to update profile.',
      });
    }

    const sql = mobileno
      ? 'UPDATE userdata SET username = ?, emailid = ?, address = ? WHERE mobileno = ?'
      : 'UPDATE userdata SET username = ?, address = ?, mobileno = ? WHERE emailid = ?';
    const params = mobileno
      ? [username, targetEmail, address, mobileno]
      : [username, address, mobileno, targetEmail];

    pool.query(sql, params, function (error, result) {
      if (error) return handleDbError(res, error, 'users/edit_user_data');
      return res.status(200).json({
        status: true,
        message: 'Details updated successfully.',
        data: result,
      });
    });
  } catch (e) {
    return handleServerError(res, e, 'users/edit_user_data');
  }
});

router.post('/edit_user_picture', requireAuth, upload.single('picture'), function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.file) {
      return res.status(400).json({ status: false, message: 'No image file uploaded.' });
    }
    const mobileno = req.body?.mobileno;
    const email = req.body?.emailid || req.body?.email;

    if (!mobileno && !email) {
      return res.status(400).json({
        status: false,
        message: 'mobileno or emailid is required.',
      });
    }

    const sql = mobileno
      ? 'UPDATE userdata SET picture = ? WHERE mobileno = ?'
      : 'UPDATE userdata SET picture = ? WHERE emailid = ?';
    const params = [req.file.filename, mobileno || email];

    pool.query(sql, params, function (error) {
      if (error) return handleDbError(res, error, 'users/edit_user_picture');
      return res.status(200).json({
        status: true,
        message: 'Picture updated successfully.',
        data: { picture: req.file.filename },
      });
    });
  } catch (e) {
    return handleServerError(res, e, 'users/edit_user_picture');
  }
});

router.post('/check_userdata', requireAuth, function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const mobileno = req.body?.mobileno;
    const email = req.body?.emailid || req.body?.email;

    if (!mobileno && !email) {
      return res.status(400).json({
        status: false,
        message: 'mobileno or email is required.',
      });
    }

    const sql = mobileno
      ? 'SELECT * FROM userdata WHERE mobileno = ? LIMIT 1'
      : 'SELECT * FROM userdata WHERE emailid = ? LIMIT 1';
    const params = [mobileno || email];

    pool.query(sql, params, function (error, result) {
      if (error) return handleDbError(res, error, 'users/check_userdata');
      if (result.length >= 1) {
        return res.status(200).json({
          status: true,
          message: 'User found.',
          data: result[0],
        });
      }
      return res.status(200).json({
        status: false,
        message: 'User not found.',
        data: null,
      });
    });
  } catch (e) {
    return handleServerError(res, e, 'users/check_userdata');
  }
});

router.post('/check_user_address', requireAuth, function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const mobileno = req.body?.mobileno;
    const email = req.body?.emailid || req.body?.email;

    if (!mobileno && !email) {
      return res.status(400).json({
        status: false,
        message: 'mobileno or email is required.',
      });
    }

    const sql = mobileno
      ? 'SELECT * FROM address WHERE mobileno = ?'
      : 'SELECT * FROM address WHERE emailid = ?';
    const params = [mobileno || email];

    pool.query(sql, params, function (error, result) {
      if (error) return handleDbError(res, error, 'users/check_user_address');
      if (result.length >= 1) {
        return res.status(200).json({
          status: true,
          message: 'Addresses found.',
          data: result,
        });
      }
      return res.status(200).json({
        status: false,
        message: 'No address found.',
        data: [],
      });
    });
  } catch (e) {
    return handleServerError(res, e, 'users/check_user_address');
  }
});

router.post('/submit_user_address', requireAuth, function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const {
      mobileno,
      address,
      landmark = '',
      pincode,
      city,
      state,
    } = req.body || {};

    if (!mobileno || !address || !pincode || !city || !state) {
      return res.status(400).json({
        status: false,
        message: 'mobileno, address, pincode, city, and state are required.',
      });
    }

    pool.query(
      'INSERT INTO address (mobileno, address, landmark, pincode, city, state) VALUES (?, ?, ?, ?, ?, ?)',
      [mobileno, address, landmark, pincode, city, state],
      function (error) {
        if (error) return handleDbError(res, error, 'users/submit_user_address');
        return res.status(200).json({
          status: true,
          message: 'Address submitted successfully.',
        });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'users/submit_user_address');
  }
});

router.post('/save_order', requireAuth, function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const {
      userid = null,
      mobileno = '',
      emailid = '',
      paymentstatus = 'COD',
      paymentid = '',
      orderlist = [],
    } = req.body || {};

    if (!Array.isArray(orderlist) || orderlist.length === 0) {
      return res.status(400).json({
        status: false,
        message: 'Order must contain at least one item.',
      });
    }

    pool.query(
      'INSERT INTO orders (userid, mobileno, emailid, orderdate, paymentstatus, paymentid) VALUES (?, ?, ?, ?, ?, ?)',
      [userid, mobileno, emailid, new Date().toISOString().split('T')[0], paymentstatus, paymentid],
      function (error, result) {
        if (error) return handleDbError(res, error, 'users/save_order:order');

        const orderId = result.insertId;
        const rows = orderlist.map((item) => [
          orderId,
          item.productdetailid,
          Number(item.price) || 0,
          Number(item.offerprice) || 0,
          Math.max(1, Number(item.qty) || 1),
        ]);

        pool.query(
          'INSERT INTO orderdetails (orderid, productdetailid, price, offerprice, qty) VALUES ?',
          [rows],
          function (detailError) {
            if (detailError) return handleDbError(res, detailError, 'users/save_order:details');
            return res.status(200).json({
              status: true,
              message: 'Order submitted successfully.',
              data: { orderid: orderId },
            });
          },
        );
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'users/save_order');
  }
});

module.exports = router;
