const express = require('express');
const router = express.Router();
const nodemailer = require('nodemailer');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const db = require('./pool');
const { ensurePool } = require('./helpers');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASSWORD,
  },
});

router.post('/send-otp', async (req, res) => {
  if (!ensurePool(res)) return;
  const email = (req.body?.email || '').trim();
  if (!email) {
    return res.status(400).json({ status: false, message: 'Email is required.' });
  }
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD) {
    return res.status(503).json({ status: false, message: 'Email service is not configured.' });
  }

  try {
    const [users] = await db
      .promise()
      .query('SELECT userid FROM userdata WHERE emailid = ? LIMIT 1', [email]);
    if (users.length === 0) {
      return res.status(404).json({ status: false, message: 'No account found with this email.' });
    }

    const otp = crypto.randomInt(100000, 999999).toString();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await db.promise().query('DELETE FROM otp_tokens WHERE email = ?', [email]);
    await db
      .promise()
      .query('INSERT INTO otp_tokens (email, otp, expires_at) VALUES (?, ?, ?)', [
        email,
        otp,
        expiresAt,
      ]);

    await transporter.sendMail({
      from: `"MedBazzar" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: 'Your MedBazzar Login OTP',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 420px; margin: auto;">
          <h2 style="color: #065f46;">MedBazzar Login OTP</h2>
          <p>Your one-time password is:</p>
          <h1 style="letter-spacing: 8px; color: #047857;">${otp}</h1>
          <p>This OTP expires in <strong>5 minutes</strong>.</p>
          <p style="color: #64748b; font-size: 12px;">
            If you didn't request this, please ignore this email.
          </p>
        </div>
      `,
    });

    return res.status(200).json({ status: true, message: 'OTP sent to your email.' });
  } catch (error) {
    console.error('[auth/send-otp] Error:', error?.message || error);
    return res.status(500).json({ status: false, message: 'Failed to send OTP.' });
  }
});

router.post('/verify-otp', async (req, res) => {
  if (!ensurePool(res)) return;
  const email = (req.body?.email || '').trim();
  const otp = String(req.body?.otp || '').trim();

  if (!email || !otp) {
    return res.status(400).json({ status: false, message: 'Email and OTP are required.' });
  }
  if (!process.env.JWT_SECRET) {
    return res.status(503).json({ status: false, message: 'Auth secret is not configured.' });
  }

  try {
    const [records] = await db
      .promise()
      .query('SELECT * FROM otp_tokens WHERE email = ? LIMIT 1', [email]);

    if (records.length === 0) {
      return res
        .status(400)
        .json({ status: false, message: 'OTP not found. Please request a new one.' });
    }

    const record = records[0];

    if (record.attempts >= 3) {
      await db.promise().query('DELETE FROM otp_tokens WHERE email = ?', [email]);
      return res
        .status(429)
        .json({ status: false, message: 'Too many attempts. Please request a new OTP.' });
    }

    if (new Date() > new Date(record.expires_at)) {
      await db.promise().query('DELETE FROM otp_tokens WHERE email = ?', [email]);
      return res
        .status(400)
        .json({ status: false, message: 'OTP has expired. Please request a new one.' });
    }

    if (String(record.otp) !== otp) {
      await db
        .promise()
        .query('UPDATE otp_tokens SET attempts = attempts + 1 WHERE email = ?', [email]);
      const remaining = Math.max(0, 2 - record.attempts);
      return res.status(400).json({
        status: false,
        message: `Invalid OTP. ${remaining} attempt(s) remaining.`,
      });
    }

    await db.promise().query('DELETE FROM otp_tokens WHERE email = ?', [email]);

    const [users] = await db
      .promise()
      .query(
        'SELECT userid, username, emailid, mobileno, picture FROM userdata WHERE emailid = ? LIMIT 1',
        [email],
      );
    if (users.length === 0) {
      return res.status(404).json({ status: false, message: 'User account not found.' });
    }

    const user = users[0];
    const token = jwt.sign(
      { id: user.userid, emailid: user.emailid },
      process.env.JWT_SECRET,
      { expiresIn: '7d' },
    );

    return res.status(200).json({
      status: true,
      message: 'Login successful',
      token,
      user: {
        userid: user.userid,
        username: user.username,
        emailid: user.emailid,
        mobileno: user.mobileno,
        picture: user.picture,
      },
    });
  } catch (error) {
    console.error('[auth/verify-otp] Error:', error?.message || error);
    return res.status(500).json({ status: false, message: 'Verification failed.' });
  }
});

module.exports = router;
