const express = require("express");
const router = express.Router();
const pool = require("./pool");
const upload = require("./multer");
const { getOrSetCache, safeDelPrefix } = require("./redis");
const { ensurePool, handleDbError } = require("./helpers");
const { requireAdmin } = require("./authMiddleware");

const invalidateProductCaches = () =>
  Promise.all([safeDelPrefix("products:"), safeDelPrefix("productdetails:")]);

router.post(
  "/submit_product",
  requireAdmin,
  upload.single("picture"),
  async function (req, res) {
    if (!ensurePool(res)) return;
    try {
      const { categoryid, subcategoryid, brandid, productname, description } =
        req.body || {};
      if (!categoryid || !subcategoryid || !brandid || !productname || !req.file) {
        return res
          .status(400)
          .json({ status: false, message: "All fields and image are required." });
      }
      await pool
        .promise()
        .query(
          "INSERT INTO products (categoryid, subcategoryid, brandid, productname, description, picture) VALUES (?, ?, ?, ?, ?, ?)",
          [
            categoryid,
            subcategoryid,
            brandid,
            productname.trim(),
            description || "",
            req.file.filename,
          ],
        );
      await invalidateProductCaches();
      return res
        .status(200)
        .json({ status: true, message: "Product submitted successfully." });
    } catch (e) {
      return handleDbError(res, e, "products/submit_product");
    }
  },
);

router.post("/edit_product_data", requireAdmin, async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const {
      categoryid,
      subcategoryid,
      brandid,
      productname,
      description,
      productid,
    } = req.body || {};
    if (!productid || !productname) {
      return res
        .status(400)
        .json({ status: false, message: "productid and productname are required." });
    }
    await pool
      .promise()
      .query(
        "UPDATE products SET categoryid = ?, subcategoryid = ?, brandid = ?, productname = ?, description = ? WHERE productid = ?",
        [
          categoryid,
          subcategoryid,
          brandid,
          productname.trim(),
          description || "",
          productid,
        ],
      );
    await invalidateProductCaches();
    return res
      .status(200)
      .json({ status: true, message: "Product updated successfully." });
  } catch (e) {
    return handleDbError(res, e, "products/edit_product_data");
  }
});

router.post(
  "/edit_product_picture",
  requireAdmin,
  upload.single("picture"),
  async function (req, res) {
    if (!ensurePool(res)) return;
    try {
      if (!req.body?.productid || !req.file) {
        return res
          .status(400)
          .json({ status: false, message: "productid and image are required." });
      }
      await pool
        .promise()
        .query("UPDATE products SET picture = ? WHERE productid = ?", [
          req.file.filename,
          req.body.productid,
        ]);
      await invalidateProductCaches();
      return res
        .status(200)
        .json({ status: true, message: "Product picture updated successfully." });
    } catch (e) {
      return handleDbError(res, e, "products/edit_product_picture");
    }
  },
);

router.post("/delete_product_data", requireAdmin, async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.productid) {
      return res
        .status(400)
        .json({ status: false, message: "productid is required." });
    }
    await pool
      .promise()
      .query("DELETE FROM products WHERE productid = ?", [req.body.productid]);
    await invalidateProductCaches();
    return res
      .status(200)
      .json({ status: true, message: "Product deleted successfully." });
  } catch (e) {
    return handleDbError(res, e, "products/delete_product_data");
  }
});

router.get("/display_all_products", async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const { data, cacheStatus } = await getOrSetCache("products:list", 300, async () => {
      const [rows] = await pool.promise().query(
        `SELECT P.*, C.categoryname, S.subcategoryname, B.brandname
         FROM products P
         LEFT JOIN category C ON C.categoryid = P.categoryid
         LEFT JOIN subcategory S ON S.subcategoryid = P.subcategoryid
         LEFT JOIN brands B ON B.brandid = P.brandid`,
      );
      return rows;
    });
    res.set("X-Cache", cacheStatus);
    return res.status(200).json({ status: true, message: "Success", data });
  } catch (e) {
    return handleDbError(res, e, "products/display_all_products");
  }
});

router.post("/fetch_all_products_by_brandid", async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.brandid) {
      return res
        .status(400)
        .json({ status: false, message: "brandid is required." });
    }
    const key = `products:brand:${req.body.brandid}`;
    const { data, cacheStatus } = await getOrSetCache(key, 300, async () => {
      const [rows] = await pool
        .promise()
        .query("SELECT * FROM products WHERE brandid = ?", [req.body.brandid]);
      return rows;
    });
    res.set("X-Cache", cacheStatus);
    return res.status(200).json({ status: true, message: "Success", data });
  } catch (e) {
    return handleDbError(res, e, "products/fetch_all_products_by_brandid");
  }
});

module.exports = router;
