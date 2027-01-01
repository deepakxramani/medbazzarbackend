const express = require('express');
const router = express.Router();
const pool = require('./pool');
const upload = require('./multer');
const { ensurePool, handleDbError, handleServerError } = require('./helpers');
const { requireAdmin } = require('./authMiddleware');

router.post('/submit_product_details', requireAdmin, upload.any(), function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const files = (req.files || []).map((item) => item.filename);
    if (files.length === 0) {
      return res.status(400).json({ status: false, message: 'At least one image is required.' });
    }
    const b = req.body || {};
    pool.query(
      `INSERT INTO productdetails
       (categoryid, subcategoryid, brandid, productid, productsubname, concernid, description, weight, weighttype, type, packaging, qty, price, offerprice, offertype, picture)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        b.categoryid,
        b.subcategoryid,
        b.brandid,
        b.productid,
        b.productsubname,
        b.concernid,
        b.description,
        b.weight,
        b.weighttype,
        b.type,
        b.packaging,
        b.qty,
        b.price,
        b.offerprice,
        b.offertype,
        files.join(','),
      ],
      function (error) {
        if (error) return handleDbError(res, error, 'productdetails/submit_product_details');
        return res.status(200).json({ status: true, message: 'Product details submitted successfully.' });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'productdetails/submit_product_details');
  }
});

router.post('/edit_product_details_data', requireAdmin, function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const b = req.body || {};
    if (!b.productdetailid) {
      return res.status(400).json({ status: false, message: 'productdetailid is required.' });
    }
    pool.query(
      `UPDATE productdetails
       SET categoryid = ?, subcategoryid = ?, brandid = ?, productid = ?, productsubname = ?,
           description = ?, weight = ?, weighttype = ?, type = ?, packaging = ?,
           qty = ?, price = ?, offerprice = ?, offertype = ?
       WHERE productdetailid = ?`,
      [
        b.categoryid,
        b.subcategoryid,
        b.brandid,
        b.productid,
        b.productsubname,
        b.description,
        b.weight,
        b.weighttype,
        b.type,
        b.packaging,
        b.qty,
        b.price,
        b.offerprice,
        b.offertype,
        b.productdetailid,
      ],
      function (error) {
        if (error) return handleDbError(res, error, 'productdetails/edit_product_details_data');
        return res.status(200).json({ status: true, message: 'Product details updated successfully.' });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'productdetails/edit_product_details_data');
  }
});

router.post('/delete_product_details_data', requireAdmin, function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.productdetailid) {
      return res.status(400).json({ status: false, message: 'productdetailid is required.' });
    }
    pool.query(
      'DELETE FROM productdetails WHERE productdetailid = ?',
      [req.body.productdetailid],
      function (error) {
        if (error) return handleDbError(res, error, 'productdetails/delete_product_details_data');
        return res.status(200).json({ status: true, message: 'Product details deleted successfully.' });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'productdetails/delete_product_details_data');
  }
});

router.get('/display_all_product_details', function (req, res) {
  if (!ensurePool(res)) return;
  try {
    pool.query(
      `SELECT PD.*, C.categoryname, S.subcategoryname, B.brandname, P.productname, P.picture AS product_picture, CON.concernname
       FROM productdetails PD
       LEFT JOIN category C ON C.categoryid = PD.categoryid
       LEFT JOIN subcategory S ON S.subcategoryid = PD.subcategoryid
       LEFT JOIN brands B ON B.brandid = PD.brandid
       LEFT JOIN products P ON P.productid = PD.productid
       LEFT JOIN concerns CON ON CON.concernid = PD.concernid`,
      function (error, result) {
        if (error) return handleDbError(res, error, 'productdetails/display_all_product_details');
        return res.status(200).json({ status: true, message: 'Success', data: result });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'productdetails/display_all_product_details');
  }
});

router.post('/edit_product_picture', requireAdmin, upload.any(), function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const files = (req.files || []).map((item) => item.filename);
    if (!req.body?.productdetailid || files.length === 0) {
      return res.status(400).json({ status: false, message: 'productdetailid and images are required.' });
    }
    pool.query(
      'UPDATE productdetails SET picture = ? WHERE productdetailid = ?',
      [files.join(','), req.body.productdetailid],
      function (error) {
        if (error) return handleDbError(res, error, 'productdetails/edit_product_picture');
        return res.status(200).json({ status: true, message: 'Pictures updated successfully.' });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'productdetails/edit_product_picture');
  }
});

module.exports = router;
