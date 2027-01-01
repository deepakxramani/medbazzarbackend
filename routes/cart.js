const express = require("express");
const router = express.Router();
const pool = require("./pool");
const { ensurePool, handleDbError } = require("./helpers");
const { requireAuth } = require("./authMiddleware");

// Shared query to return live product details + prices joined with cart qty
const FETCH_CART_SQL = `
  SELECT
    C.qty AS cartQty,
    PD.*,
    P.productname,
    P.picture AS product_picture,
    PD.description AS pd_description,
    PD.picture AS multi_picture,
    CAT.categoryname,
    S.subcategoryname,
    B.brandname,
    CON.concernname
  FROM cart C
  INNER JOIN productdetails PD ON PD.productdetailid = C.productdetailid
  INNER JOIN products P ON P.productid = PD.productid
  LEFT JOIN category CAT ON CAT.categoryid = PD.categoryid
  LEFT JOIN subcategory S ON S.subcategoryid = PD.subcategoryid
  LEFT JOIN brands B ON B.brandid = PD.brandid
  LEFT JOIN concerns CON ON CON.concernid = PD.concernid
  WHERE C.userid = ?
`;

// Helper: only allow user JWTs with a numeric user id
function getUserId(req, res) {
  const userId = req.user?.id;
  if (!userId || req.user?.role === "admin") {
    res
      .status(403)
      .json({ status: false, message: "Customer account required." });
    return null;
  }
  return userId;
}

// 1. GET /cart — Load logged-in user's cart
router.get("/", requireAuth, async (req, res) => {
  if (!ensurePool(res)) return;
  const userId = getUserId(req, res);
  if (!userId) return;

  try {
    const [rows] = await pool.promise().query(FETCH_CART_SQL, [userId]);
    return res
      .status(200)
      .json({ status: true, message: "Success", data: rows });
  } catch (err) {
    return handleDbError(res, err, "cart/get");
  }
});

// 2. POST /cart/set — Add/update item qty (qty <= 0 removes item)
router.post("/set", requireAuth, async (req, res) => {
  if (!ensurePool(res)) return;
  const userId = getUserId(req, res);
  if (!userId) return;

  const { productdetailid, qty } = req.body || {};
  const safeQty = Math.min(99, Math.floor(Number(qty) || 0));

  if (!productdetailid) {
    return res
      .status(400)
      .json({ status: false, message: "productdetailid is required." });
  }

  try {
    if (safeQty <= 0) {
      await pool
        .promise()
        .query("DELETE FROM cart WHERE userid = ? AND productdetailid = ?", [
          userId,
          productdetailid,
        ]);
    } else {
      await pool.promise().query(
        `INSERT INTO cart (userid, productdetailid, qty)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE qty = VALUES(qty)`,
        [userId, productdetailid, safeQty],
      );
    }
    return res.status(200).json({ status: true, message: "Cart updated." });
  } catch (err) {
    return handleDbError(res, err, "cart/set");
  }
});

// 3. POST /cart/merge — Merge guest localStorage cart on login & return merged cart
router.post("/merge", requireAuth, async (req, res) => {
  if (!ensurePool(res)) return;
  const userId = getUserId(req, res);
  if (!userId) return;

  const items = Array.isArray(req.body?.items) ? req.body.items : [];

  try {
    const validItems = items
      .filter((i) => i && i.productdetailid && Number(i.qty) > 0)
      .map((i) => [
        userId,
        i.productdetailid,
        Math.min(99, Math.floor(Number(i.qty))),
      ]);

    if (validItems.length > 0) {
      await pool.promise().query(
        `INSERT INTO cart (userid, productdetailid, qty)
         VALUES ?
         ON DUPLICATE KEY UPDATE qty = LEAST(99, GREATEST(qty, VALUES(qty)))`,
        [validItems],
      );
    }

    const [rows] = await pool.promise().query(FETCH_CART_SQL, [userId]);
    return res
      .status(200)
      .json({ status: true, message: "Cart merged.", data: rows });
  } catch (err) {
    return handleDbError(res, err, "cart/merge");
  }
});

// 4. POST /cart/clear — Clear user's cart (e.g. after checkout)
router.post("/clear", requireAuth, async (req, res) => {
  if (!ensurePool(res)) return;
  const userId = getUserId(req, res);
  if (!userId) return;

  try {
    await pool.promise().query("DELETE FROM cart WHERE userid = ?", [userId]);
    return res.status(200).json({ status: true, message: "Cart cleared." });
  } catch (err) {
    return handleDbError(res, err, "cart/clear");
  }
});

module.exports = router;
