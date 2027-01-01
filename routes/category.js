const express = require("express");
const { safeDel } = require("./redis");
const router = express.Router();
const pool = require("./pool");
const upload = require("./multer");
const { ensurePool, handleDbError, handleServerError } = require("./helpers");
const { requireAdmin } = require("./authMiddleware");

router.post(
  "/submit_category",
  requireAdmin,
  upload.single("picture"),
  async function (req, res) {
    if (!ensurePool(res)) return;
    try {
      if (!req.body?.categoryname || !req.file) {
        return res.status(400).json({
          status: false,
          message: "Category name and image are required.",
        });
      }
      pool.query(
        "INSERT INTO category (categoryname, picture) VALUES (?, ?)",
        [req.body.categoryname.trim(), req.file.filename],
        async function (error) {
          if (error)
            return handleDbError(res, error, "category/submit_category");
          // instead of await redis.del('categories'):
          await safeDel("categories");
          return res.status(200).json({
            status: true,
            message: "Category submitted successfully.",
          });
        },
      );
    } catch (e) {
      return handleServerError(res, e, "category/submit_category");
    }
  },
);

router.post("/edit_category_data", requireAdmin, async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.categoryid || !req.body?.categoryname) {
      return res.status(400).json({
        status: false,
        message: "categoryid and categoryname are required.",
      });
    }
    pool.query(
      "UPDATE category SET categoryname = ? WHERE categoryid = ?",
      [req.body.categoryname.trim(), req.body.categoryid],
      async function (error) {
        if (error)
          return handleDbError(res, error, "category/edit_category_data");
        // instead of await redis.del('categories'):
        await safeDel("categories");
        return res
          .status(200)
          .json({ status: true, message: "Category updated successfully." });
      },
    );
  } catch (e) {
    return handleServerError(res, e, "category/edit_category_data");
  }
});

router.post(
  "/edit_category_picture",
  requireAdmin,
  upload.single("picture"),
  async function (req, res) {
    if (!ensurePool(res)) return;
    try {
      if (!req.body?.categoryid || !req.file) {
        return res.status(400).json({
          status: false,
          message: "categoryid and image are required.",
        });
      }
      pool.query(
        "UPDATE category SET picture = ? WHERE categoryid = ?",
        [req.file.filename, req.body.categoryid],
        async function (error) {
          if (error)
            return handleDbError(res, error, "category/edit_category_picture");
          // instead of await redis.del('categories'):
          await safeDel("categories");
          return res
            .status(200)
            .json({ status: true, message: "Picture updated successfully." });
        },
      );
    } catch (e) {
      return handleServerError(res, e, "category/edit_category_picture");
    }
  },
);

router.post("/delete_category_data", requireAdmin, async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.categoryid) {
      return res
        .status(400)
        .json({ status: false, message: "categoryid is required." });
    }
    pool.query(
      "DELETE FROM category WHERE categoryid = ?",
      [req.body.categoryid],
      async function (error, result) {
        if (error)
          return handleDbError(res, error, "category/delete_category_data");
        // instead of await redis.del('categories'):
        await safeDel("categories");
        return res.status(200).json({
          status: true,
          message: "Category deleted successfully.",
          data: result,
        });
      },
    );
  } catch (e) {
    return handleServerError(res, e, "category/delete_category_data");
  }
});

router.get("/display_all_category", async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const [result] = await pool.promise().query("SELECT * FROM category");
    return res
      .status(200)
      .json({ status: true, message: "Success", data: result });
  } catch (e) {
    return handleDbError(res, e, "category/display_all_category");
  }
});

module.exports = router;
