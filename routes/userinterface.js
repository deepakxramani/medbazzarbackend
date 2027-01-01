const express = require("express");
const router = express.Router();
const pool = require("./pool");
const { getOrSetCache } = require("./redis");
const { ensurePool, handleDbError, handleServerError } = require("./helpers");

const PUBLIC_CACHE_CONTROL = "public, max-age=60, stale-while-revalidate=300";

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

const queryAsync = async (sql, params = []) => {
  const [rows] = await pool.promise().query(sql, params);
  return rows;
};

async function handleShowAllBanners(req, res) {
  if (!ensurePool(res)) return;
  try {
    const bannertype = String(
      req.query?.bannertype || req.body?.bannertype || "",
    ).trim();
    const key = `banners:${bannertype.toLowerCase() || "all"}`;
    const sql = bannertype
      ? "SELECT * FROM banners WHERE bannertype = ?"
      : "SELECT * FROM banners";
    const params = bannertype ? [bannertype] : [];

    const { data, cacheStatus } = await getOrSetCache(key, 900, () =>
      queryAsync(sql, params),
    );
    res.set("X-Cache", cacheStatus);
    if (req.method === "GET") {
      res.set("Cache-Control", PUBLIC_CACHE_CONTROL);
    }
    return res.status(200).json({ status: true, message: "Success", data });
  } catch (e) {
    return handleDbError(res, e, "userinterface/show_all_banners");
  }
}

router.get("/show_all_banners", handleShowAllBanners);
router.post("/show_all_banners", handleShowAllBanners);

router.get("/show_all_brands", async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const { data, cacheStatus } = await getOrSetCache("brands:all", 1800, () =>
      queryAsync("SELECT * FROM brands WHERE brandid != 0"),
    );
    res.set("X-Cache", cacheStatus);
    res.set("Cache-Control", PUBLIC_CACHE_CONTROL);
    return res.status(200).json({ status: true, message: "Success", data });
  } catch (e) {
    return handleDbError(res, e, "userinterface/show_all_brands");
  }
});

router.get("/display_all_brands", async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const { data, cacheStatus } = await getOrSetCache("brands:all", 1800, () =>
      queryAsync("SELECT * FROM brands WHERE brandid != 0"),
    );
    res.set("X-Cache", cacheStatus);
    res.set("Cache-Control", PUBLIC_CACHE_CONTROL);
    return res.status(200).json({ status: true, message: "Success", data });
  } catch (e) {
    return handleDbError(res, e, "userinterface/display_all_brands");
  }
});

router.get("/display_all_category", async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const { data, cacheStatus } = await getOrSetCache(
      "categories:all",
      1800,
      () => queryAsync("SELECT * FROM category"),
    );
    res.set("X-Cache", cacheStatus);
    res.set("Cache-Control", PUBLIC_CACHE_CONTROL);
    return res.status(200).json({ status: true, message: "Success", data });
  } catch (e) {
    return handleDbError(res, e, "userinterface/display_all_category");
  }
});

router.post("/fetch_all_subcategory_by_categoryid", async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const { categoryid } = req.body || {};
    if (!categoryid) {
      return res
        .status(400)
        .json({ status: false, message: "categoryid is required." });
    }
    const key = `subcategories:fetch:${categoryid}`;
    const { data, cacheStatus } = await getOrSetCache(key, 1800, () =>
      queryAsync(
        "SELECT subcategoryid, subcategoryname, categoryid, picture FROM subcategory WHERE categoryid = ?",
        [categoryid],
      ),
    );
    res.set("X-Cache", cacheStatus);
    return res.status(200).json({ status: true, message: "Success", data });
  } catch (e) {
    return handleDbError(
      res,
      e,
      "userinterface/fetch_all_subcategory_by_categoryid",
    );
  }
});

router.post(
  "/display_all_subcategory_by_categoryid",
  async function (req, res) {
    if (!ensurePool(res)) return;
    try {
      const { categoryid } = req.body || {};
      if (!categoryid) {
        return res
          .status(400)
          .json({ status: false, message: "categoryid is required." });
      }
      const key = `subcategories:all:${categoryid}`;
      const { data, cacheStatus } = await getOrSetCache(key, 1800, () =>
        queryAsync("SELECT * FROM subcategory WHERE categoryid = ?", [
          categoryid,
        ]),
      );
      res.set("X-Cache", cacheStatus);
      return res.status(200).json({ status: true, message: "Success", data });
    } catch (e) {
      return handleDbError(
        res,
        e,
        "userinterface/display_all_subcategory_by_categoryid",
      );
    }
  },
);

async function handleProductsByOffer(req, res) {
  if (!ensurePool(res)) return;
  try {
    const offertype = String(req.query?.offertype || req.body?.offertype || "")
      .trim()
      .toLowerCase();
    const key = `products:offer:${offertype || "all"}`;
    const sql = offertype
      ? `${PRODUCT_DETAIL_SELECT} WHERE LOWER(PD.offertype) = LOWER(?)`
      : PRODUCT_DETAIL_SELECT;
    const params = offertype ? [offertype] : [];

    const { data, cacheStatus } = await getOrSetCache(key, 600, () =>
      queryAsync(sql, params),
    );
    res.set("X-Cache", cacheStatus);
    if (req.method === "GET") {
      res.set("Cache-Control", PUBLIC_CACHE_CONTROL);
    }
    return res.status(200).json({ status: true, message: "Success", data });
  } catch (e) {
    return handleDbError(
      res,
      e,
      "userinterface/display_all_product_details_by_offer",
    );
  }
}

router.get("/display_all_product_details_by_offer", handleProductsByOffer);
router.post("/display_all_product_details_by_offer", handleProductsByOffer);

router.get("/display_all_concerns", async function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const { data, cacheStatus } = await getOrSetCache(
      "concerns:all",
      1800,
      () => queryAsync("SELECT * FROM concerns"),
    );
    res.set("X-Cache", cacheStatus);
    res.set("Cache-Control", PUBLIC_CACHE_CONTROL);
    return res.status(200).json({ status: true, message: "Success", data });
  } catch (e) {
    return handleDbError(res, e, "userinterface/display_all_concerns");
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
      const cleanPat = hasPat ? String(rawPat).trim().toLowerCase() : "";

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

      // Skip caching very long arbitrary search strings to prevent Redis memory bloat
      const shouldCache = cleanPat.length <= 32;
      const key = `products:filter:cat=${hasCat ? rawCat : "all"}:q=${cleanPat || "none"}`;

      const { data, cacheStatus } = shouldCache
        ? await getOrSetCache(key, 300, () => queryAsync(sql, params))
        : { data: await queryAsync(sql, params), cacheStatus: "BYPASS" };

      res.set("X-Cache", cacheStatus);
      return res.status(200).json({ status: true, message: "Success", data });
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
