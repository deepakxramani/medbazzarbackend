const express = require('express');
const router = express.Router();
const pool = require('./pool');
const upload = require('./multer');
const { ensurePool, handleDbError, handleServerError } = require('./helpers');
const { requireAdmin } = require('./authMiddleware');

router.post('/submit_brand', requireAdmin, upload.single('brandicon'), function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.brandname || !req.file) {
      return res.status(400).json({ status: false, message: 'Brand name and logo are required.' });
    }
    pool.query(
      'INSERT INTO brands (brandname, brandicon) VALUES (?, ?)',
      [req.body.brandname.trim(), req.file.filename],
      function (error) {
        if (error) return handleDbError(res, error, 'brands/submit_brand');
        return res.status(200).json({ status: true, message: 'Brand submitted successfully.' });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'brands/submit_brand');
  }
});

router.post('/edit_brand_data', requireAdmin, function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.brandid || !req.body?.brandname) {
      return res.status(400).json({ status: false, message: 'brandid and brandname are required.' });
    }
    pool.query(
      'UPDATE brands SET brandname = ? WHERE brandid = ?',
      [req.body.brandname.trim(), req.body.brandid],
      function (error) {
        if (error) return handleDbError(res, error, 'brands/edit_brand_data');
        return res.status(200).json({ status: true, message: 'Brand updated successfully.' });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'brands/edit_brand_data');
  }
});

router.post('/edit_brand_icon', requireAdmin, upload.single('brandicon'), function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.brandid || !req.file) {
      return res.status(400).json({ status: false, message: 'brandid and logo are required.' });
    }
    pool.query(
      'UPDATE brands SET brandicon = ? WHERE brandid = ?',
      [req.file.filename, req.body.brandid],
      function (error) {
        if (error) return handleDbError(res, error, 'brands/edit_brand_icon');
        return res.status(200).json({ status: true, message: 'Brand logo updated successfully.' });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'brands/edit_brand_icon');
  }
});

router.post('/delete_brand_data', requireAdmin, function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.brandid) {
      return res.status(400).json({ status: false, message: 'brandid is required.' });
    }
    pool.query('DELETE FROM brands WHERE brandid = ?', [req.body.brandid], function (error) {
      if (error) return handleDbError(res, error, 'brands/delete_brand_data');
      return res.status(200).json({ status: true, message: 'Brand deleted successfully.' });
    });
  } catch (e) {
    return handleServerError(res, e, 'brands/delete_brand_data');
  }
});

router.get('/display_all_brands', function (req, res) {
  if (!ensurePool(res)) return;
  try {
    pool.query('SELECT * FROM brands WHERE brandid != 0', function (error, result) {
      if (error) return handleDbError(res, error, 'brands/display_all_brands');
      return res.status(200).json({ status: true, message: 'Success', data: result });
    });
  } catch (e) {
    return handleServerError(res, e, 'brands/display_all_brands');
  }
});

router.post('/fetch_all_brands_by_subcategoryid', function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.subcategoryid) {
      return res.status(400).json({ status: false, message: 'subcategoryid is required.' });
    }
    pool.query(
      'SELECT * FROM brands WHERE subcategoryid = ?',
      [req.body.subcategoryid],
      function (error, result) {
        if (error) return handleDbError(res, error, 'brands/fetch_all_brands_by_subcategoryid');
        return res.status(200).json({ status: true, message: 'Success', data: result });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'brands/fetch_all_brands_by_subcategoryid');
  }
});

module.exports = router;
