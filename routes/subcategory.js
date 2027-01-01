const express = require("express");
const router = express.Router();
const pool = require("./pool");
const upload = require("./multer");
const { getOrSetCache, safeDelPrefix } = require("./redis");
const { ensurePool, handleDbError } = require("./helpers");
const { requireAdmin } = require("./authMiddleware");

const invalidateSubCategoryCaches = () =>
  Promise.all([
    safeDelPrefix("subcategories:"),
    safeDelPrefix("products:"),
    safeDelPrefix("productdetails:"),
  ]);

router.post(
  "/submit_subcategory",
  requireAdmin,
  upload.single("picture"),
  async function (req, res) {
    if (!ensurePool(res)) return;
    try {
      if (!req.body?.categoryid || !req.body?.subcategoryname || !req.file) {
        return res
          .status(400)
          .json({ status: false, message: "Category, name, and image are required." });
      }
      await pool
        .promise()
        .query(
          "INSERT INTO subcategory (categoryid, subcategoryname, picture) VALUES (?, ?, ?)",
          [req.body.categoryid, req.body.subcategoryname.trim(), req.file.filename],
        );
      await invalidateSubCategoryCaches();
      return res
        .status(200)
        .json({ status: true, message: "Sub-category submitted successfully." });
    } catch (e) {
      return handleDbError(res, e, "subcategory/submit_subcategory");
    }
  },
);

router.post("/edit_subcategory_data", requireAdmin, async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.subcategoryid || !req.body?.categoryid || !req.body?.subcategoryname) {
      return res.status(400).json({ status: false, message: "All fields are required." });
    }
    await pool
      .promise()
      .query(
        "UPDATE subcategory SET categoryid = ?, subcategoryname = ? WHERE subcategoryid = ?",
        [req.body.categoryid, req.body.subcategoryname.trim(), req.body.subcategoryid],
      );
    await invalidateSubCategoryCaches();
    return res
      .status(200)
      .json({ status: true, message: "Sub-category updated successfully." });
  } catch (e) {
    return handleDbError(res, e, "subcategory/edit_subcategory_data");
  }
});

router.post(
  "/edit_subcategory_picture",
  requireAdmin,
  upload.single("picture"),
  async function (req, res) {
    if (!ensurePool(res)) return;
    try {
      if (!req.body?.subcategoryid || !req.file) {
        return res
          .status(400)
          .json({ status: false, message: "subcategoryid and image are required." });
      }
      await pool
        .promise()
        .query("UPDATE subcategory SET picture = ? WHERE subcategoryid = ?", [
          req.file.filename,
          req.body.subcategoryid,
        ]);
      await invalidateSubCategoryCaches();
      return res
        .status(200)
        .json({ status: true, message: "Sub-category icon updated successfully." });
    } catch (e) {
      return handleDbError(res, e, "subcategory/edit_subcategory_picture");
    }
  },
);

router.post("/delete_subcategory_data", requireAdmin, async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.subcategoryid) {
      return res
        .status(400)
        .json({ status: false, message: "subcategoryid is required." });
    }
    await pool
      .promise()
      .query("DELETE FROM subcategory WHERE subcategoryid = ?", [
        req.body.subcategoryid,
      ]);
    await invalidateSubCategoryCaches();
    return res
      .status(200)
      .json({ status: true, message: "Sub-category deleted successfully." });
  } catch (e) {
    return handleDbError(res, e, "subcategory/delete_subcategory_data");
  }
});

router.get("/display_all_subcategory", async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const { data, cacheStatus } = await getOrSetCache(
      "subcategories:list",
      1800,
      async () => {
        const [rows] = await pool
          .promise()
          .query(
            "SELECT S.*, C.categoryname FROM subcategory S LEFT JOIN category C ON C.categoryid = S.categoryid",
          );
        return rows;
      },
    );
    res.set("X-Cache", cacheStatus);
    return res.status(200).json({ status: true, message: "Success", data });
  } catch (e) {
    return handleDbError(res, e, "subcategory/display_all_subcategory");
  }
});

router.post("/fetch_all_subcategory_by_categoryid", async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.categoryid) {
      return res
        .status(400)
        .json({ status: false, message: "categoryid is required." });
    }
    const key = `subcategories:fetch:${req.body.categoryid}`;
    const { data, cacheStatus } = await getOrSetCache(key, 1800, async () => {
      const [rows] = await pool
        .promise()
        .query(
          "SELECT subcategoryid, subcategoryname, categoryid FROM subcategory WHERE categoryid = ?",
          [req.body.categoryid],
        );
      return rows;
    });
    res.set("X-Cache", cacheStatus);
    return res.status(200).json({ status: true, message: "Success", data });
  } catch (e) {
    return handleDbError(res, e, "subcategory/fetch_all_subcategory_by_categoryid");
  }
});

module.exports = router;
