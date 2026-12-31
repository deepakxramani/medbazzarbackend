const express = require("express");
const { safeGet, safeSet, redis } = require("./redis");
const router = express.Router();
const pool = require("./pool");
const { ensurePool, handleDbError, handleServerError } = require("./helpers");

const PRODUCT_DETAIL_SELECT = `
  SELECT PD.*,
    P.productname,
    P.description AS product_description,
    P.picture AS product_picture,
    PD.description AS pd_description,
    PD.picture AS multi_picture,
    C.categoryname,
    S.subcategoryname,
    B.brandname,
    CON.concernname
  FROM productdetails PD
  INNER JOIN products P ON PD.productid = P.productid
  LEFT JOIN category C ON C.categoryid = PD.categoryid
  LEFT JOIN subcategory S ON S.subcategoryid = PD.subcategoryid
  LEFT JOIN brands B ON B.brandid = PD.brandid
  LEFT JOIN concerns CON ON CON.concernid = PD.concernid
`;

router.post("/show_all_banners", function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const bannertype = req.body?.bannertype;
    const sql = bannertype
      ? "SELECT * FROM banners WHERE bannertype = ?"
      : "SELECT * FROM banners";
    const params = bannertype ? [bannertype] : [];

    pool.query(sql, params, function (error, result) {
      if (error)
        return handleDbError(res, error, "userinterface/show_all_banners");
      return res
        .status(200)
        .json({ status: true, message: "Success", data: result });
    });
  } catch (e) {
    return handleServerError(res, e, "userinterface/show_all_banners");
  }
});

router.get("/show_all_brands", function (req, res) {
  if (!ensurePool(res)) return;
  try {
    pool.query(
      "SELECT * FROM brands WHERE brandid != 0",
      function (error, result) {
        if (error)
          return handleDbError(res, error, "userinterface/show_all_brands");
        return res
          .status(200)
          .json({ status: true, message: "Success", data: result });
      },
    );
  } catch (e) {
    return handleServerError(res, e, "userinterface/show_all_brands");
  }
});

router.get("/display_all_brands", function (req, res) {
  if (!ensurePool(res)) return;
  try {
    pool.query(
      "SELECT * FROM brands WHERE brandid != 0",
      function (error, result) {
        if (error)
          return handleDbError(res, error, "userinterface/display_all_brands");
        return res
          .status(200)
          .json({ status: true, message: "Success", data: result });
      },
    );
  } catch (e) {
    return handleServerError(res, e, "userinterface/display_all_brands");
  }
});

router.get("/display_all_category", async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const cached = await safeGet("categories");
    if (cached) {
      console.log("CACHE HIT - served from Redis!");
      res.set("X-Cache", "HIT");
      res.set("Cache-Control", "public, max-age=300");
      return res
        .status(200)
        .json({ status: true, message: "Success", data: cached });
    }

    // 2. Not in Redis -> ask MySQL/TiDB (the back room)
    console.log("CACHE MISS - asking database...");
    pool.query("SELECT * FROM category", async function (error, result) {
      if (error)
        return handleDbError(res, error, "userinterface/display_all_category");

      // 3. Save in Redis for 60 seconds (EX = expire)
      await safeSet("categories", result, 1800);
      res.set("X-Cache", "MISS");
      res.set("Cache-Control", "public, max-age=300");

      return res
        .status(200)
        .json({ status: true, message: "Success", data: result });
    });
  } catch (e) {
    return handleServerError(res, e, "userinterface/display_all_category");
  }
});

router.post("/fetch_all_subcategory_by_categoryid", function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const { categoryid } = req.body || {};
    if (!categoryid) {
      return res
        .status(400)
        .json({ status: false, message: "categoryid is required." });
    }
    pool.query(
      "SELECT subcategoryid, subcategoryname, categoryid, picture FROM subcategory WHERE categoryid = ?",
      [categoryid],
      function (error, result) {
        if (error)
          return handleDbError(
            res,
            error,
            "userinterface/fetch_all_subcategory_by_categoryid",
          );
        return res
          .status(200)
          .json({ status: true, message: "Success", data: result });
      },
    );
  } catch (e) {
    return handleServerError(
      res,
      e,
      "userinterface/fetch_all_subcategory_by_categoryid",
    );
  }
});

router.post("/display_all_subcategory_by_categoryid", function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const { categoryid } = req.body || {};
    if (!categoryid) {
      return res
        .status(400)
        .json({ status: false, message: "categoryid is required." });
    }
    pool.query(
      "SELECT * FROM subcategory WHERE categoryid = ?",
      [categoryid],
      function (error, result) {
        if (error)
          return handleDbError(
            res,
            error,
            "userinterface/display_all_subcategory_by_categoryid",
          );
        return res
          .status(200)
          .json({ status: true, message: "Success", data: result });
      },
    );
  } catch (e) {
    return handleServerError(
      res,
      e,
      "userinterface/display_all_subcategory_by_categoryid",
    );
  }
});

router.post("/display_all_product_details_by_offer", function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const offertype = (req.body?.offertype || "").trim();
    const sql = offertype
      ? `${PRODUCT_DETAIL_SELECT} WHERE LOWER(PD.offertype) = LOWER(?)`
      : PRODUCT_DETAIL_SELECT;
    const params = offertype ? [offertype] : [];

    pool.query(sql, params, function (error, result) {
      if (error)
        return handleDbError(
          res,
          error,
          "userinterface/display_all_product_details_by_offer",
        );
      return res
        .status(200)
        .json({ status: true, message: "Success", data: result });
    });
  } catch (e) {
    return handleServerError(
      res,
      e,
      "userinterface/display_all_product_details_by_offer",
    );
  }
});

router.get("/display_all_concerns", function (req, res) {
  if (!ensurePool(res)) return;
  try {
    pool.query("SELECT * FROM concerns", function (error, result) {
      if (error)
        return handleDbError(res, error, "userinterface/display_all_concerns");
      return res
        .status(200)
        .json({ status: true, message: "Success", data: result });
    });
  } catch (e) {
    return handleServerError(res, e, "userinterface/display_all_concerns");
  }
});

router.post(
  "/display_all_productdetail_by_category",
  async function (req, res) {
    if (!ensurePool(res)) return;
    try {
      const rawCat = req.body?.categoryid;
      const rawPat = req.body?.pattern;
      const hasCat =
        rawCat !== undefined && rawCat !== null && String(rawCat).trim() !== "";
      const hasPat =
        rawPat !== undefined && rawPat !== null && String(rawPat).trim() !== "";

      let sql = PRODUCT_DETAIL_SELECT;
      const conditions = [];
      const params = [];

      if (hasCat) {
        conditions.push("PD.categoryid = ?");
        params.push(rawCat);
      }
      if (hasPat) {
        const pat = `%${String(rawPat).trim()}%`;
        conditions.push(
          "(P.productname LIKE ? OR PD.productsubname LIKE ? OR B.brandname LIKE ?)",
        );
        params.push(pat, pat, pat);
      }

      if (conditions.length > 0) {
        sql += ` WHERE ${conditions.join(" AND ")}`;
      }

      pool.query(sql, params, function (error, result) {
        if (error)
          return handleDbError(
            res,
            error,
            "userinterface/display_all_productdetail_by_category",
          );
        return res
          .status(200)
          .json({ status: true, message: "Success", data: result });
      });
    } catch (e) {
      return handleServerError(
        res,
        e,
        "userinterface/display_all_productdetail_by_category",
      );
    }
  },
);

module.exports = router;
