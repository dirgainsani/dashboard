const express = require("express");
const bcrypt = require("bcrypt");
const pool = require("../config/database");
const { requireRole } = require("../middleware/auth");

const router = express.Router();

router.use(requireRole("super_admin"));

// GET ALL USERS
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, name, username, role, is_active, created_at
       FROM users
       ORDER BY id ASC`,
    );

    return res.json({
      success: true,
      users: result.rows,
    });
  } catch (error) {
    console.error("Get users error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Gagal mengambil data pengguna.",
    });
  }
});

// CREATE USER
router.post("/", async (req, res) => {
  try {
    const { name, username, password, role } = req.body;

    if (
      typeof name !== "string" ||
      typeof username !== "string" ||
      typeof password !== "string" ||
      !name.trim() ||
      !username.trim() ||
      name.trim().length > 100 ||
      username.trim().length > 50 ||
      password.length < 6
    ) {
      return res.status(400).json({
        success: false,
        message: "Data tidak valid. Password minimal 6 karakter.",
      });
    }

    const selectedRole = role || "user";

    if (!["user", "super_admin"].includes(selectedRole)) {
      return res.status(400).json({
        success: false,
        message: "Role tidak valid.",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const result = await pool.query(
      `INSERT INTO users (name, username, password, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, username, role, is_active, created_at`,
      [name.trim(), username.trim(), hashedPassword, selectedRole],
    );

    return res.status(201).json({
      success: true,
      message: "Pengguna berhasil dibuat.",
      user: result.rows[0],
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "Username sudah digunakan.",
      });
    }

    console.error("Create user error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Gagal membuat pengguna.",
    });
  }
});

// UPDATE USER
router.put("/:id", async (req, res) => {
  const client = await pool.connect();

  try {
    const userId = Number(req.params.id);
    const { name, username, role, is_active } = req.body;

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({
        success: false,
        message: "ID pengguna tidak valid.",
      });
    }

    if (
      typeof name !== "string" ||
      typeof username !== "string" ||
      !name.trim() ||
      !username.trim() ||
      name.trim().length > 100 ||
      username.trim().length > 50
    ) {
      return res.status(400).json({
        success: false,
        message: "Nama dan username wajib diisi.",
      });
    }

    if (!["user", "super_admin"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Role tidak valid.",
      });
    }

    if (typeof is_active !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "Status akun tidak valid.",
      });
    }

    await client.query("BEGIN");

    // Kunci perubahan role agar pemeriksaan admin terakhir konsisten
    await client.query("LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE");

    const currentResult = await client.query(
      "SELECT id, role, is_active FROM users WHERE id = $1",
      [userId],
    );

    if (!currentResult.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        success: false,
        message: "Pengguna tidak ditemukan.",
      });
    }

    const currentUser = currentResult.rows[0];
    const isSelf = userId === req.session.user.id;

    if (isSelf && (role !== "super_admin" || is_active !== true)) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        success: false,
        message:
          "Anda tidak dapat menurunkan role atau menonaktifkan akun sendiri.",
      });
    }

    const losesAdminAccess =
      currentUser.role === "super_admin" &&
      currentUser.is_active &&
      (role !== "super_admin" || !is_active);

    if (losesAdminAccess) {
      const countResult = await client.query(
        `SELECT COUNT(*)::int AS total
         FROM users
         WHERE role = 'super_admin' AND is_active = TRUE`,
      );

      if (countResult.rows[0].total <= 1) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          success: false,
          message:
            "Super Admin terakhir tidak dapat diturunkan atau dinonaktifkan.",
        });
      }
    }

    const result = await client.query(
      `UPDATE users
       SET name = $1,
           username = $2,
           role = $3,
           is_active = $4,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $5
       RETURNING id, name, username, role, is_active, created_at`,
      [name.trim(), username.trim(), role, is_active, userId],
    );

    await client.query("COMMIT");

    return res.json({
      success: true,
      message: "Data pengguna berhasil diperbarui.",
      user: result.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "Username sudah digunakan.",
      });
    }

    console.error("Update user error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Gagal memperbarui pengguna.",
    });
  } finally {
    client.release();
  }
});

// RESET PASSWORD
router.patch("/:id/password", async (req, res) => {
  try {
    const userId = Number(req.params.id);
    const { password } = req.body;

    if (
      !Number.isInteger(userId) ||
      userId <= 0 ||
      typeof password !== "string" ||
      password.length < 6
    ) {
      return res.status(400).json({
        success: false,
        message: "ID tidak valid atau password minimal 6 karakter.",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const result = await pool.query(
      `UPDATE users
       SET password = $1,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING id`,
      [hashedPassword, userId],
    );

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: "Pengguna tidak ditemukan.",
      });
    }

    return res.json({
      success: true,
      message: "Password berhasil diubah.",
    });
  } catch (error) {
    console.error("Reset password error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Gagal mengubah password.",
    });
  }
});

// DELETE USER — DISABLED
router.delete("/:id", (req, res) => {
  return res.status(403).json({
    success: false,
    message:
      "Penghapusan pengguna dinonaktifkan. Gunakan fitur nonaktifkan akun.",
  });
});

module.exports = router;
