"use strict";

require("dotenv").config();

const express = require("express");
const session = require("express-session");
const PgSession = require("connect-pg-simple")(session);
const helmet = require("helmet");
const path = require("path");

const pool = require("./config/database");

// Import routes
const authRoutes = require("./routes/auth");
const usersRoutes = require("./routes/users");
const projectsRoutes = require("./routes/projects");
const salesRoutes = require("./routes/sales");

// Import middleware
const { requireAuth, requireRole } = require("./middleware/auth");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Validasi konfigurasi penting
if (!process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET belum diatur di file .env");
}

if (process.env.DB_NAME !== "project_dashboard") {
  throw new Error("DB_NAME harus menggunakan project_dashboard");
}

// Security middleware
// CSP dinonaktifkan sementara agar Google Fonts dan library frontend
// yang sudah digunakan tidak terblokir.
app.use(
  helmet({
    contentSecurityPolicy: false,
  }),
);

// Parsing request
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Session configuration
app.use(
  session({
    name: "projecttrack.sid",
    store: new PgSession({
      pool,
      tableName: "user_sessions",
      createTableIfMissing: true,
    }),
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 8,
    },
  }),
);

// Database health check
app.get("/api/db-health", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT current_database() AS database, NOW() AS server_time",
    );

    res.json({
      success: true,
      message: "PostgreSQL berhasil terhubung!",
      database: result.rows[0].database,
      serverTime: result.rows[0].server_time,
    });
  } catch (error) {
    console.error("Database health error:", error.message);

    res.status(500).json({
      success: false,
      message: "Database gagal terhubung.",
    });
  }
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/projects", projectsRoutes);
app.use("/api/sales", salesRoutes);

// Protected route untuk tes autentikasi
app.get("/api/protected", requireAuth, (req, res) => {
  res.json({
    success: true,
    message: "Akses berhasil!",
    user: req.session.user,
  });
});

// Protected route khusus Super Admin
app.get("/api/admin/test", requireRole("super_admin"), (req, res) => {
  res.json({
    success: true,
    message: "Akses Super Admin berhasil!",
  });
});

// Sajikan frontend dari folder Dashboard/Frontend
app.use(express.static(path.join(__dirname, "../Frontend")));

// API yang tidak ditemukan
app.use("/api", (req, res) => {
  res.status(404).json({
    success: false,
    message: "Endpoint API tidak ditemukan.",
  });
});

// Error handler
app.use((error, req, res, next) => {
  console.error("Server error:", error);

  res.status(500).json({
    success: false,
    message: "Terjadi kesalahan pada server.",
  });
});

// Jalankan server
app.listen(PORT, () => {
  console.log("----------------------------------");
  console.log("project_dashboard Backend");
  console.log("Database: project_dashboard");
  console.log(`Server: http://localhost:${PORT}`);
  console.log("----------------------------------");
});
