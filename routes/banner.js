const express = require('express');
const router = express.Router();
const pool = require('./pool');
const upload = require('./multer');
const { ensurePool, handleDbError, handleServerError } = require('./helpers');
const { requireAdmin } = require('./authMiddleware');

router.post('/submit_banner_details', requireAdmin, upload.any(), function (req, res) {
  if (!ensurePool(res)) return;
  try {
    const files = (req.files || []).map((item) => item.filename);
    if (!req.body?.bannertype || files.length === 0) {
      return res.status(400).json({ status: false, message: 'Banner type and images are required.' });
    }
    pool.query(
      'INSERT INTO banners (bannertype, brandid, picture) VALUES (?, ?, ?)',
      [req.body.bannertype, req.body.brandid || 0, files.join(',')],
      function (error) {
        if (error) return handleDbError(res, error, 'banner/submit_banner_details');
        return res.status(200).json({ status: true, message: 'Banners submitted successfully.' });
      },
    );
  } catch (e) {
    return handleServerError(res, e, 'banner/submit_banner_details');
  }
});

module.exports = router;
