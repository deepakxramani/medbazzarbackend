const express = require('express');
const router = express.Router();
const pool = require('./pool');
const upload = require('./multer');
const { ensurePool, handleDbError, handleServerError } = require('./helpers');
const { requireAdmin } = require('./authMiddleware');

router.post('/submit_concern_details', requireAdmin, upload.single('picture'), function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.concernname || !req.file) {
      return res.status(400).json({ status: false, message: 'Concern name and icon are required.' });
    }
    pool.query(
      'INSERT INTO concerns (concernname, picture) VALUES (?, ?)',
      [req.body.concernname.trim(), req.file.filename],
      function (error, result) {
        if (error) return handleDbError(res, error, 'concern/submit_concern_details');
        return res.status(200).json({
          status: true,
          message: 'Concern details submitted successfully.',
          data: result,
        });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'concern/submit_concern_details');
  }
});

router.get('/display_all_concerns', function (req, res) {
  if (!ensurePool(res)) return;
  try {
    pool.query('SELECT * FROM concerns', function (error, result) {
      if (error) return handleDbError(res, error, 'concern/display_all_concerns');
      return res.status(200).json({ status: true, message: 'Success', data: result });
    });
  } catch (e) {
    return handleServerError(res, e, 'concern/display_all_concerns');
  }
});

router.post('/edit_concern_data', requireAdmin, function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.concernid || !req.body?.concernname) {
      return res.status(400).json({ status: false, message: 'concernid and concernname are required.' });
    }
    pool.query(
      'UPDATE concerns SET concernname = ? WHERE concernid = ?',
      [req.body.concernname.trim(), req.body.concernid],
      function (error) {
        if (error) return handleDbError(res, error, 'concern/edit_concern_data');
        return res.status(200).json({ status: true, message: 'Concern updated successfully.' });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'concern/edit_concern_data');
  }
});

router.post('/edit_concern_picture', requireAdmin, upload.single('picture'), function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.concernid || !req.file) {
      return res.status(400).json({ status: false, message: 'concernid and icon are required.' });
    }
    pool.query(
      'UPDATE concerns SET picture = ? WHERE concernid = ?',
      [req.file.filename, req.body.concernid],
      function (error) {
        if (error) return handleDbError(res, error, 'concern/edit_concern_picture');
        return res.status(200).json({ status: true, message: 'Picture updated successfully.' });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'concern/edit_concern_picture');
  }
});

router.post('/delete_concern_data', requireAdmin, function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.concernid) {
      return res.status(400).json({ status: false, message: 'concernid is required.' });
    }
    pool.query(
      'DELETE FROM concerns WHERE concernid = ?',
      [req.body.concernid],
      function (error, result) {
        if (error) return handleDbError(res, error, 'concern/delete_concern_data');
        return res.status(200).json({
          status: true,
          message: 'Concern deleted successfully.',
          data: result,
        });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'concern/delete_concern_data');
  }
});

module.exports = router;
