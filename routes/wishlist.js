const express = require('express');
const router = express.Router();
const pool = require('./pool');
const { ensurePool, handleDbError } = require('./helpers');
const { requireAuth } = require('./authMiddleware');

// Shared query to return live product details + prices joined with wishlist
const FETCH_WISHLIST_SQL = `
  SELECT
    PD.*,
    P.productname,
    P.picture AS product_picture,
    PD.description AS pd_description,
    PD.picture AS multi_picture,
    CAT.categoryname,
    S.subcategoryname,
    B.brandname,
    CON.concernname,
    W.created_at AS wishlisted_at
  FROM wishlist W
  INNER JOIN productdetails PD ON PD.productdetailid = W.productdetailid
  INNER JOIN products P ON P.productid = PD.productid
  LEFT JOIN category CAT ON CAT.categoryid = PD.categoryid
  LEFT JOIN subcategory S ON S.subcategoryid = PD.subcategoryid
  LEFT JOIN brands B ON B.brandid = PD.brandid
  LEFT JOIN concerns CON ON CON.concernid = PD.concernid
  WHERE W.userid = ?
  ORDER BY W.created_at DESC
`;

// Only allow customer JWTs with a valid user id (blocks admin token confusion & IDOR)
function getUserId(req, res) {
  const userId = req.user?.id;
  if (!userId || req.user?.role === 'admin') {
    res.status(403).json({ status: false, message: 'Customer account required.' });
    return null;
  }
  return userId;
}

// 1. GET /wishlist — Load logged-in user's wishlist
router.get('/', requireAuth, async (req, res) => {
  if (!ensurePool(res)) return;
  const userId = getUserId(req, res);
  if (!userId) return;

  try {
    const [rows] = await pool.promise().query(FETCH_WISHLIST_SQL, [userId]);
    return res.status(200).json({ status: true, message: 'Success', data: rows });
  } catch (err) {
    return handleDbError(res, err, 'wishlist/get');
  }
});

// 2. POST /wishlist/toggle — Add if missing, remove if present
router.post('/toggle', requireAuth, async (req, res) => {
  if (!ensurePool(res)) return;
  const userId = getUserId(req, res);
  if (!userId) return;

  const { productdetailid } = req.body || {};
  if (!productdetailid) {
    return res.status(400).json({ status: false, message: 'productdetailid is required.' });
  }

  try {
    const [existing] = await pool
      .promise()
      .query('SELECT wishlistid FROM wishlist WHERE userid = ? AND productdetailid = ? LIMIT 1', [
        userId,
        productdetailid,
      ]);

    if (existing.length > 0) {
      await pool
        .promise()
        .query('DELETE FROM wishlist WHERE userid = ? AND productdetailid = ?', [
          userId,
          productdetailid,
        ]);
      return res.status(200).json({ status: true, added: false, message: 'Removed from wishlist.' });
    }

    await pool
      .promise()
      .query('INSERT IGNORE INTO wishlist (userid, productdetailid) VALUES (?, ?)', [
        userId,
        productdetailid,
      ]);
    return res.status(200).json({ status: true, added: true, message: 'Added to wishlist.' });
  } catch (err) {
    return handleDbError(res, err, 'wishlist/toggle');
  }
});

// 3. POST /wishlist/remove — Remove a single item
router.post('/remove', requireAuth, async (req, res) => {
  if (!ensurePool(res)) return;
  const userId = getUserId(req, res);
  if (!userId) return;

  const { productdetailid } = req.body || {};
  if (!productdetailid) {
    return res.status(400).json({ status: false, message: 'productdetailid is required.' });
  }

  try {
    await pool
      .promise()
      .query('DELETE FROM wishlist WHERE userid = ? AND productdetailid = ?', [
        userId,
        productdetailid,
      ]);
    return res.status(200).json({ status: true, message: 'Removed from wishlist.' });
  } catch (err) {
    return handleDbError(res, err, 'wishlist/remove');
  }
});

// 4. POST /wishlist/merge — Merge guest localStorage wishlist on login & return merged list
router.post('/merge', requireAuth, async (req, res) => {
  if (!ensurePool(res)) return;
  const userId = getUserId(req, res);
  if (!userId) return;

  const ids = Array.isArray(req.body?.productdetailids) ? req.body.productdetailids : [];

  try {
    const validRows = [...new Set(ids.filter((id) => id !== undefined && id !== null && String(id).trim() !== ''))].map(
      (id) => [userId, id],
    );

    if (validRows.length > 0) {
      await pool
        .promise()
        .query('INSERT IGNORE INTO wishlist (userid, productdetailid) VALUES ?', [validRows]);
    }

    const [rows] = await pool.promise().query(FETCH_WISHLIST_SQL, [userId]);
    return res.status(200).json({ status: true, message: 'Wishlist merged.', data: rows });
  } catch (err) {
    return handleDbError(res, err, 'wishlist/merge');
  }
});

// 5. POST /wishlist/clear — Clear user's wishlist
router.post('/clear', requireAuth, async (req, res) => {
  if (!ensurePool(res)) return;
  const userId = getUserId(req, res);
  if (!userId) return;

  try {
    await pool.promise().query('DELETE FROM wishlist WHERE userid = ?', [userId]);
    return res.status(200).json({ status: true, message: 'Wishlist cleared.' });
  } catch (err) {
    return handleDbError(res, err, 'wishlist/clear');
  }
});

module.exports = router;
