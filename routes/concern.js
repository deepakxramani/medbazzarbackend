const express = require("express");
const router = express.Router();
const pool = require("./pool");
const upload = require("./multer");
const { getOrSetCache, safeDelPrefix } = require("./redis");
const { ensurePool, handleDbError } = require("./helpers");
const { requireAdmin } = require("./authMiddleware");

const invalidateConcernCaches = () =>
  Promise.all([
    safeDelPrefix("concerns:"),
    safeDelPrefix("products:"),
    safeDelPrefix("productdetails:"),
  ]);

router.post(
  "/submit_concern_details",
  requireAdmin,
  upload.single("picture"),
  async function (req, res) {
    if (!ensurePool(res)) return;
    try {
      if (!req.body?.concernname || !req.file) {
        return res
          .status(400)
          .json({ status: false, message: "Concern name and icon are required." });
      }
      const [result] = await pool
        .promise()
        .query("INSERT INTO concerns (concernname, picture) VALUES (?, ?)", [
          req.body.concernname.trim(),
          req.file.filename,
        ]);
      await invalidateConcernCaches();
      return res.status(200).json({
        status: true,
        message: "Concern details submitted successfully.",
        data: result,
      });
    } catch (e) {
      return handleDbError(res, e, "concern/submit_concern_details");
    }
  },
);

router.get("/display_all_concerns", async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const { data, cacheStatus } = await getOrSetCache("concerns:all", 1800, async () => {
      const [rows] = await pool.promise().query("SELECT * FROM concerns");
      return rows;
    });
    res.set("X-Cache", cacheStatus);
    return res.status(200).json({ status: true, message: "Success", data });
  } catch (e) {
    return handleDbError(res, e, "concern/display_all_concerns");
  }
});

router.post("/edit_concern_data", requireAdmin, async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.concernid || !req.body?.concernname) {
      return res
        .status(400)
        .json({ status: false, message: "concernid and concernname are required." });
    }
    await pool
      .promise()
      .query("UPDATE concerns SET concernname = ? WHERE concernid = ?", [
        req.body.concernname.trim(),
        req.body.concernid,
      ]);
    await invalidateConcernCaches();
    return res
      .status(200)
      .json({ status: true, message: "Concern updated successfully." });
  } catch (e) {
    return handleDbError(res, e, "concern/edit_concern_data");
  }
});

router.post(
  "/edit_concern_picture",
  requireAdmin,
  upload.single("picture"),
  async function (req, res) {
    if (!ensurePool(res)) return;
    try {
      if (!req.body?.concernid || !req.file) {
        return res
          .status(400)
          .json({ status: false, message: "concernid and icon are required." });
      }
      await pool
        .promise()
        .query("UPDATE concerns SET picture = ? WHERE concernid = ?", [
          req.file.filename,
          req.body.concernid,
        ]);
      await invalidateConcernCaches();
      return res
        .status(200)
        .json({ status: true, message: "Picture updated successfully." });
    } catch (e) {
      return handleDbError(res, e, "concern/edit_concern_picture");
    }
  },
);

router.post("/delete_concern_data", requireAdmin, async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    if (!req.body?.concernid) {
      return res
        .status(400)
        .json({ status: false, message: "concernid is required." });
    }
    const [result] = await pool
      .promise()
      .query("DELETE FROM concerns WHERE concernid = ?", [req.body.concernid]);
    await invalidateConcernCaches();
    return res.status(200).json({
      status: true,
      message: "Concern deleted successfully.",
      data: result,
    });
  } catch (e) {
    return handleDbError(res, e, "concern/delete_concern_data");
  }
});

module.exports = router;
