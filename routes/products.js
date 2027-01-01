const express = require('express');
const router = express.Router();
const pool = require('./pool');
const upload = require('./multer');
const { ensurePool, handleDbError, handleServerError } = require('./helpers');
const { requireAdmin } = require('./authMiddleware');

router.post('/submit_product', requireAdmin, upload.single('picture'), function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const { categoryid, subcategoryid, brandid, productname, description } = req.body || {};
    if (!categoryid || !subcategoryid || !brandid || !productname || !req.file) {
      return res.status(400).json({ status: false, message: 'All fields and image are required.' });
    }
    pool.query(
      'INSERT INTO products (categoryid, subcategoryid, brandid, productname, description, picture) VALUES (?, ?, ?, ?, ?, ?)',
      [categoryid, subcategoryid, brandid, productname.trim(), description || '', req.file.filename],
      function (error) {
        if (error) return handleDbError(res, error, 'products/submit_product');
        return res.status(200).json({ status: true, message: 'Product submitted successfully.' });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'products/submit_product');
  }
});

router.post('/edit_product_data', requireAdmin, function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const { categoryid, subcategoryid, brandid, productname, description, productid } = req.body || {};
    if (!productid || !productname) {
      return res.status(400).json({ status: false, message: 'productid and productname are required.' });
    }
    pool.query(
      'UPDATE products SET categoryid = ?, subcategoryid = ?, brandid = ?, productname = ?, description = ? WHERE productid = ?',
      [categoryid, subcategoryid, brandid, productname.trim(), description || '', productid],
      function (error) {
        if (error) return handleDbError(res, error, 'products/edit_product_data');
        return res.status(200).json({ status: true, message: 'Product updated successfully.' });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'products/edit_product_data');
  }
});

router.post('/edit_product_picture', requireAdmin, upload.single('picture'), function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.productid || !req.file) {
      return res.status(400).json({ status: false, message: 'productid and image are required.' });
    }
    pool.query(
      'UPDATE products SET picture = ? WHERE productid = ?',
      [req.file.filename, req.body.productid],
      function (error) {
        if (error) return handleDbError(res, error, 'products/edit_product_picture');
        return res.status(200).json({ status: true, message: 'Product picture updated successfully.' });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'products/edit_product_picture');
  }
});

router.post('/delete_product_data', requireAdmin, function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.productid) {
      return res.status(400).json({ status: false, message: 'productid is required.' });
    }
    pool.query('DELETE FROM products WHERE productid = ?', [req.body.productid], function (error) {
      if (error) return handleDbError(res, error, 'products/delete_product_data');
      return res.status(200).json({ status: true, message: 'Product deleted successfully.' });
    });
  } catch (e) {
    return handleServerError(res, e, 'products/delete_product_data');
  }
});

router.get('/display_all_products', function (req, res) {
  if (!ensurePool(res)) return;
  try {
    pool.query(
      `SELECT P.*, C.categoryname, S.subcategoryname, B.brandname
       FROM products P
       LEFT JOIN category C ON C.categoryid = P.categoryid
       LEFT JOIN subcategory S ON S.subcategoryid = P.subcategoryid
       LEFT JOIN brands B ON B.brandid = P.brandid`,
      function (error, result) {
        if (error) return handleDbError(res, error, 'products/display_all_products');
        return res.status(200).json({ status: true, message: 'Success', data: result });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'products/display_all_products');
  }
});

router.post('/fetch_all_products_by_brandid', function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.brandid) {
      return res.status(400).json({ status: false, message: 'brandid is required.' });
    }
    pool.query('SELECT * FROM products WHERE brandid = ?', [req.body.brandid], function (error, result) {
      if (error) return handleDbError(res, error, 'products/fetch_all_products_by_brandid');
      return res.status(200).json({ status: true, message: 'Success', data: result });
    });
  } catch (e) {
    return handleServerError(res, e, 'products/fetch_all_products_by_brandid');
  }
});

module.exports = router;
