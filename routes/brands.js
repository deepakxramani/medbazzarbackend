const express = require("express");
const router = express.Router();
const pool = require("./pool");
const upload = require("./multer");
const { getOrSetCache, safeDelPrefix } = require("./redis");
const { ensurePool, handleDbError } = require("./helpers");
const { requireAdmin } = require("./authMiddleware");

const invalidateBrandCaches = () =>
  Promise.all([
    safeDelPrefix("brands:"),
    safeDelPrefix("products:"),
    safeDelPrefix("productdetails:"),
  ]);

router.post(
  "/submit_brand",
  requireAdmin,
  upload.single("brandicon"),
  async function (req, res) {
    if (!ensurePool(res)) return;
    try {
      if (!req.body?.brandname || !req.file) {
        return res
          .status(400)
          .json({ status: false, message: "Brand name and logo are required." });
      }
      await pool
        .promise()
        .query("INSERT INTO brands (brandname, brandicon) VALUES (?, ?)", [
          req.body.brandname.trim(),
          req.file.filename,
        ]);
      await invalidateBrandCaches();
      return res
        .status(200)
        .json({ status: true, message: "Brand submitted successfully." });
    } catch (e) {
      return handleDbError(res, e, "brands/submit_brand");
    }
  },
);

router.post("/edit_brand_data", requireAdmin, async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.brandid || !req.body?.brandname) {
      return res
        .status(400)
        .json({ status: false, message: "brandid and brandname are required." });
    }
    await pool
      .promise()
      .query("UPDATE brands SET brandname = ? WHERE brandid = ?", [
        req.body.brandname.trim(),
        req.body.brandid,
      ]);
    await invalidateBrandCaches();
    return res
      .status(200)
      .json({ status: true, message: "Brand updated successfully." });
  } catch (e) {
    return handleDbError(res, e, "brands/edit_brand_data");
  }
});

router.post(
  "/edit_brand_icon",
  requireAdmin,
  upload.single("brandicon"),
  async function (req, res) {
    if (!ensurePool(res)) return;
    try {
      if (!req.body?.brandid || !req.file) {
        return res
          .status(400)
          .json({ status: false, message: "brandid and logo are required." });
      }
      await pool
        .promise()
        .query("UPDATE brands SET brandicon = ? WHERE brandid = ?", [
          req.file.filename,
          req.body.brandid,
        ]);
      await invalidateBrandCaches();
      return res
        .status(200)
        .json({ status: true, message: "Brand logo updated successfully." });
    } catch (e) {
      return handleDbError(res, e, "brands/edit_brand_icon");
    }
  },
);

router.post("/delete_brand_data", requireAdmin, async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.brandid) {
      return res
        .status(400)
        .json({ status: false, message: "brandid is required." });
    }
    await pool
      .promise()
      .query("DELETE FROM brands WHERE brandid = ?", [req.body.brandid]);
    await invalidateBrandCaches();
    return res
      .status(200)
      .json({ status: true, message: "Brand deleted successfully." });
  } catch (e) {
    return handleDbError(res, e, "brands/delete_brand_data");
  }
});

router.get("/display_all_brands", async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const { data, cacheStatus } = await getOrSetCache("brands:all", 1800, async () => {
      const [rows] = await pool
        .promise()
        .query("SELECT * FROM brands WHERE brandid != 0");
      return rows;
    });
    res.set("X-Cache", cacheStatus);
    return res.status(200).json({ status: true, message: "Success", data });
  } catch (e) {
    return handleDbError(res, e, "brands/display_all_brands");
  }
});

router.post("/fetch_all_brands_by_subcategoryid", async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.subcategoryid) {
      return res
        .status(400)
        .json({ status: false, message: "subcategoryid is required." });
    }
    const key = `brands:sub:${req.body.subcategoryid}`;
    const { data, cacheStatus } = await getOrSetCache(key, 1800, async () => {
      const [rows] = await pool
        .promise()
        .query("SELECT * FROM brands WHERE subcategoryid = ?", [
          req.body.subcategoryid,
        ]);
      return rows;
    });
    res.set("X-Cache", cacheStatus);
    return res.status(200).json({ status: true, message: "Success", data });
  } catch (e) {
    return handleDbError(res, e, "brands/fetch_all_brands_by_subcategoryid");
  }
});

module.exports = router;
