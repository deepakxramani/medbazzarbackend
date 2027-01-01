require("dotenv").config();
var createError = require("http-errors");
var express = require("express");
var path = require("path");
var cookieParser = require("cookie-parser");
var logger = require("morgan");
var cors = require("cors");
const rateLimiter = require("./routes/ratelimiter");
const { checkRedisHealth } = require("./routes/redis");
var multer = require("multer");
var pool = require("./routes/pool");
var checkDbHealth =
  pool && typeof pool.checkDbHealth === "function"
    ? pool.checkDbHealth
    : async () => ({ connected: false, code: "NO_POOL" });

var usersRouter = require("./routes/users");
var categoryRouter = require("./routes/category");
var brandsRouter = require("./routes/brands");
var subcategoryRouter = require("./routes/subcategory");
var productsRouter = require("./routes/products");
var productDetailsRouter = require("./routes/productdetails");
var adminRouter = require("./routes/admin");
var bannersRouter = require("./routes/banner");
var concernsRouter = require("./routes/concern");
var userInterfaceRouter = require("./routes/userinterface");
var authRoutes = require("./routes/auth");
const cartRouter = require("./routes/cart");
const wishlistRouter = require("./routes/wishlist");

var app = express();

// Hide Express fingerprint
app.disable("x-powered-by");

// Basic security headers
app.use(function (req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// Configure CORS once, before routes
const defaultOrigins = [
  "https://medbazzar.netlify.app",
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:5173",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:5173",
];
const envOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);
const allowedOrigins = new Set([...defaultOrigins, ...envOrigins]);

app.use(
  cors({
    origin: function (origin, callback) {
      // Allow server-to-server / curl / same-origin requests with no Origin header
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    exposedHeaders: [
      "X-Cache",
      "X-RateLimit-Limit",
      "X-RateLimit-Remaining",
      "Retry-After",
    ],
  }),
);

// View engine setup
app.set("views", path.join(__dirname, "views"));
app.set("view engine", "ejs");

app.use(logger(process.env.NODE_ENV === "production" ? "combined" : "dev"));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public"), { maxAge: "7d" }));

// Health check endpoint (safe diagnostics, no secrets leaked)
app.get("/health", async function (req, res) {
  const [db, redis] = await Promise.all([checkDbHealth(), checkRedisHealth()]);
  res.status(db.connected ? 200 : 503).json({
    status: db.connected ? "ok" : "degraded",
    db: db.connected ? "connected" : "disconnected",
    ...(db.code ? { dbErrorCode: db.code } : {}),
    redis,
    timestamp: new Date().toISOString(),
  });
});

// Routes
app.use("/users", usersRouter);
app.use("/cart", cartRouter);
app.use("/wishlist", wishlistRouter);
app.use("/category", categoryRouter);
app.use("/brands", brandsRouter);
app.use("/subcategory", subcategoryRouter);
app.use("/products", productsRouter);
app.use("/productdetails", productDetailsRouter);
app.use("/banner", bannersRouter);
app.use("/concern", concernsRouter);
app.use(
  "/userinterface",
  rateLimiter({ maxRequests: 100, windowSeconds: 60, keyPrefix: "api" }),
  userInterfaceRouter,
);
app.use(
  "/admin",
  rateLimiter({ maxRequests: 5, windowSeconds: 60, keyPrefix: "admin" }),
  adminRouter,
);
app.use(
  "/auth",
  rateLimiter({ maxRequests: 5, windowSeconds: 60, keyPrefix: "auth" }),
  authRoutes,
);

// Catch 404
app.use(function (req, res, next) {
  next(createError(404, "Endpoint not found"));
});

// Global error handler (JSON for API / Multer errors)
app.use(function (err, req, res, next) {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({
      status: false,
      message:
        err.code === "LIMIT_FILE_SIZE"
          ? "File is too large. Maximum allowed size is 5 MB."
          : err.message,
    });
  }

  const statusCode = err.status || 500;
  if (statusCode >= 500) {
    console.error("Unhandled Error:", err.message || err);
  }

  return res.status(statusCode).json({
    status: false,
    message:
      statusCode >= 500 && process.env.NODE_ENV === "production"
        ? "Internal Server Error"
        : err.message || "Internal Server Error",
  });
});

module.exports = app;
