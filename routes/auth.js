const express = require("express");
const router = express.Router();
const nodemailer = require("nodemailer");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const db = require("./pool");
const { redis, safeGet, safeSet, safeDel } = require("./redis");
const { ensurePool } = require("./helpers");

const OTP_TTL_SECONDS = 300; // 5 minutes
const MAX_OTP_ATTEMPTS = 3;

const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 587,
  secure: false, // STARTTLS on 587
  family: 4, // Force IPv4 (Render containers lack outbound IPv6 -> avoids ENETUNREACH)
  connectionTimeout: 8000,
  greetingTimeout: 8000,
  socketTimeout: 10000,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASSWORD,
  },
});

async function sendOtpEmail({ to, subject, html }) {
  // Option 1: Brevo HTTP API — works on Render Free Tier (port 443) & NO domain required!
  if (process.env.BREVO_API_KEY) {
    const senderEmail = process.env.BREVO_SENDER_EMAIL || process.env.EMAIL_USER;
    if (!senderEmail) {
      throw new Error("Set BREVO_SENDER_EMAIL or EMAIL_USER to your verified Brevo sender email.");
    }
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": process.env.BREVO_API_KEY,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender: { name: "MedBazzar", email: senderEmail },
        to: [{ email: to }],
        subject,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(`Brevo API ${response.status}: ${errText}`);
    }
    return;
  }

  // Option 2: HTTPS Email API (Resend) — works on Render Free Tier (port 443)
  if (process.env.RESEND_API_KEY) {
    const from = process.env.RESEND_FROM || "MedBazzar <onboarding@resend.dev>";
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: [to], subject, html }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(`Resend API ${response.status}: ${errText}`);
    }
    return;
  }

  // Option 3: Gmail SMTP (works locally and on hosts that allow outbound SMTP)
  await transporter.sendMail({
    from: `"MedBazzar" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    html,
  });
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isRedisReady() {
  return Boolean(redis && redis.status === "ready");
}

function constantTimeEquals(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// ─── POST /auth/send-otp ─────────────────────────────────────────────────────
router.post("/send-otp", async (req, res) => {
  if (!ensurePool(res)) return;
  const email = String(req.body?.email || "").trim().toLowerCase();

  if (!EMAIL_REGEX.test(email)) {
    return res.status(400).json({
      status: false,
      message: "Please enter a valid email address.",
    });
  }
  if (
    !process.env.BREVO_API_KEY &&
    !process.env.RESEND_API_KEY &&
    (!process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD)
  ) {
    return res.status(503).json({
      status: false,
      message: "Email service is not configured.",
    });
  }
  // Security: Fail-CLOSED for OTPs (never silently skip OTP storage!)
  if (!isRedisReady()) {
    return res.status(503).json({
      status: false,
      message: "OTP service is temporarily unavailable. Please try again shortly.",
    });
  }

  try {
    // Check if account already exists so UI knows whether to show Sign In or Sign Up fields
    const [users] = await db
      .promise()
      .query("SELECT userid FROM userdata WHERE LOWER(emailid) = ? LIMIT 1", [email]);
    const isNewUser = users.length === 0;

    // Cryptographically secure 6-digit OTP
    const otp = crypto.randomInt(100000, 999999).toString();

    // Store in Redis with 5-minute TTL & reset wrong-attempt counter
    const otpKey = `otp:${email}`;
    const attemptsKey = `otp:attempts:${email}`;
    await safeSet(otpKey, otp, OTP_TTL_SECONDS);
    await safeDel(attemptsKey);

    // Send OTP via HTTPS API (Resend) or Gmail SMTP fallback
    await sendOtpEmail({
      to: email,
      subject: "Your MedBazzar Verification Code",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 440px; margin: auto; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; background: #ffffff;">
          <h2 style="color: #065f46; margin: 0 0 8px;">MedBazzar Verification Code</h2>
          <p style="color: #475569; font-size: 14px; margin: 0 0 20px;">
            ${isNewUser ? "Use the code below to finish creating your account:" : "Use the code below to sign in to your account:"}
          </p>
          <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 12px; padding: 16px; text-align: center; margin-bottom: 20px;">
            <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #065f46;">${otp}</span>
          </div>
          <p style="color: #475569; font-size: 13px; margin: 0 0 8px;">
            This code expires in <strong>5 minutes</strong>. Do not share it with anyone.
          </p>
          <p style="color: #94a3b8; font-size: 12px; margin: 0;">
            If you didn't request this code, you can safely ignore this email.
          </p>
        </div>
      `,
    });

    return res.status(200).json({
      status: true,
      isNewUser,
      message: "OTP sent to your email address.",
    });
  } catch (error) {
    // Clean up OTP if email delivery failed
    await safeDel(`otp:${email}`);
    console.error("[auth/send-otp] Error:", error?.message || error);
    return res.status(500).json({
      status: false,
      message: "Failed to send OTP email. Please try again.",
    });
  }
});

// ─── POST /auth/verify-otp ───────────────────────────────────────────────────
router.post("/verify-otp", async (req, res) => {
  if (!ensurePool(res)) return;
  const email = String(req.body?.email || "").trim().toLowerCase();
  const otp = String(req.body?.otp || "").trim();
  const username = String(req.body?.username || "").trim();
  const mobileno = String(req.body?.mobileno || "").trim();

  if (!EMAIL_REGEX.test(email) || !/^\d{6}$/.test(otp)) {
    return res.status(400).json({
      status: false,
      message: "Please provide a valid email and 6-digit OTP.",
    });
  }
  if (!process.env.JWT_SECRET) {
    return res.status(503).json({
      status: false,
      message: "Auth secret is not configured.",
    });
  }
  if (!isRedisReady()) {
    return res.status(503).json({
      status: false,
      message: "OTP service is temporarily unavailable.",
    });
  }

  const otpKey = `otp:${email}`;
  const attemptsKey = `otp:attempts:${email}`;

  try {
    const savedOtp = await safeGet(otpKey);
    if (!savedOtp) {
      return res.status(400).json({
        status: false,
        message: "OTP expired or not found. Please request a new code.",
      });
    }

    // Constant-time comparison prevents timing attacks
    if (!constantTimeEquals(savedOtp, otp)) {
      const attempts = await redis.incr(attemptsKey);
      if (attempts === 1) await redis.expire(attemptsKey, OTP_TTL_SECONDS);

      if (attempts >= MAX_OTP_ATTEMPTS) {
        await safeDel(otpKey);
        await safeDel(attemptsKey);
        return res.status(429).json({
          status: false,
          message: "Too many invalid attempts. Please request a new OTP.",
        });
      }

      return res.status(400).json({
        status: false,
        message: `Invalid OTP. ${MAX_OTP_ATTEMPTS - attempts} attempt(s) remaining.`,
      });
    }

    // Lookup existing user
    const [existingUsers] = await db
      .promise()
      .query(
        "SELECT userid, username, emailid, mobileno, address, picture FROM userdata WHERE LOWER(emailid) = ? LIMIT 1",
        [email],
      );

    let user = existingUsers[0] || null;

    if (!user) {
      // Validate registration fields BEFORE consuming the OTP
      if (!username) {
        return res.status(400).json({
          status: false,
          message: "Please enter your full name to create an account.",
        });
      }
      if (!/^[6-9]\d{9}$/.test(mobileno)) {
        return res.status(400).json({
          status: false,
          message: "Please enter a valid 10-digit mobile number.",
        });
      }

      const [insertResult] = await db
        .promise()
        .query(
          "INSERT INTO userdata (mobileno, emailid, username, address) VALUES (?, ?, ?, ?)",
          [mobileno, email, username, ""],
        );

      user = {
        userid: insertResult.insertId,
        username,
        emailid: email,
        mobileno,
        address: "",
        picture: "",
      };
    }

    // Valid OTP used -> delete immediately (one-time use!)
    await safeDel(otpKey);
    await safeDel(attemptsKey);

    const token = jwt.sign(
      { id: user.userid, emailid: user.emailid, role: "user" },
      process.env.JWT_SECRET,
      { expiresIn: "7d" },
    );

    return res.status(200).json({
      status: true,
      message: "Verification successful.",
      token,
      user,
    });
  } catch (error) {
    console.error("[auth/verify-otp] Error:", error?.message || error);
    return res.status(500).json({
      status: false,
      message: "Verification failed. Please try again.",
    });
  }
});

module.exports = router;
