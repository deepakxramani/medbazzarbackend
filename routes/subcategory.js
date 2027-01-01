const express = require('express');
const router = express.Router();
const pool = require('./pool');
const upload = require('./multer');
const { ensurePool, handleDbError, handleServerError } = require('./helpers');
const { requireAdmin } = require('./authMiddleware');

router.post('/submit_subcategory', requireAdmin, upload.single('picture'), function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.categoryid || !req.body?.subcategoryname || !req.file) {
      return res.status(400).json({ status: false, message: 'Category, name, and image are required.' });
    }
    pool.query(
      'INSERT INTO subcategory (categoryid, subcategoryname, picture) VALUES (?, ?, ?)',
      [req.body.categoryid, req.body.subcategoryname.trim(), req.file.filename],
      function (error) {
        if (error) return handleDbError(res, error, 'subcategory/submit_subcategory');
        return res.status(200).json({ status: true, message: 'Sub-category submitted successfully.' });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'subcategory/submit_subcategory');
  }
});

router.post('/edit_subcategory_data', requireAdmin, function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.subcategoryid || !req.body?.categoryid || !req.body?.subcategoryname) {
      return res.status(400).json({ status: false, message: 'All fields are required.' });
    }
    pool.query(
      'UPDATE subcategory SET categoryid = ?, subcategoryname = ? WHERE subcategoryid = ?',
      [req.body.categoryid, req.body.subcategoryname.trim(), req.body.subcategoryid],
      function (error) {
        if (error) return handleDbError(res, error, 'subcategory/edit_subcategory_data');
        return res.status(200).json({ status: true, message: 'Sub-category updated successfully.' });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'subcategory/edit_subcategory_data');
  }
});

router.post('/edit_subcategory_picture', requireAdmin, upload.single('picture'), function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.subcategoryid || !req.file) {
      return res.status(400).json({ status: false, message: 'subcategoryid and image are required.' });
    }
    pool.query(
      'UPDATE subcategory SET picture = ? WHERE subcategoryid = ?',
      [req.file.filename, req.body.subcategoryid],
      function (error) {
        if (error) return handleDbError(res, error, 'subcategory/edit_subcategory_picture');
        return res.status(200).json({ status: true, message: 'Sub-category icon updated successfully.' });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'subcategory/edit_subcategory_picture');
  }
});

router.post('/delete_subcategory_data', requireAdmin, function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.subcategoryid) {
      return res.status(400).json({ status: false, message: 'subcategoryid is required.' });
    }
    pool.query(
      'DELETE FROM subcategory WHERE subcategoryid = ?',
      [req.body.subcategoryid],
      function (error) {
        if (error) return handleDbError(res, error, 'subcategory/delete_subcategory_data');
        return res.status(200).json({ status: true, message: 'Sub-category deleted successfully.' });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'subcategory/delete_subcategory_data');
  }
});

router.get('/display_all_subcategory', function (req, res) {
  if (!ensurePool(res)) return;
  try {
    pool.query(
      'SELECT S.*, C.categoryname FROM subcategory S LEFT JOIN category C ON C.categoryid = S.categoryid',
      function (error, result) {
        if (error) return handleDbError(res, error, 'subcategory/display_all_subcategory');
        return res.status(200).json({ status: true, message: 'Success', data: result });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'subcategory/display_all_subcategory');
  }
});

router.post('/fetch_all_subcategory_by_categoryid', function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.categoryid) {
      return res.status(400).json({ status: false, message: 'categoryid is required.' });
    }
    pool.query(
      'SELECT subcategoryid, subcategoryname, categoryid FROM subcategory WHERE categoryid = ?',
      [req.body.categoryid],
      function (error, result) {
        if (error) return handleDbError(res, error, 'subcategory/fetch_all_subcategory_by_categoryid');
        return res.status(200).json({ status: true, message: 'Success', data: result });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'subcategory/fetch_all_subcategory_by_categoryid');
  }
});

module.exports = router;
