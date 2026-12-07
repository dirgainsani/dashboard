const express = require("express");
const pool = require("../config/database");
const { requireAuth, requireRole } = require("../middleware/auth");

const router = express.Router();

// Semua endpoint sales wajib login
router.use(requireAuth);

// GET seluruh sales
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, name, phone, email, is_active, created_at
       FROM sales
       ORDER BY name ASC`,
    );

    res.json({
      success: true,
      sales: result.rows,
    });
  } catch (error) {
    console.error("Get sales error:", error.message);

    res.status(500).json({
      success: false,
      message: "Gagal mengambil data sales.",
    });
  }
});

// TAMBAH sales — Super Admin
router.post("/", requireRole("super_admin"), async (req, res) => {
  try {
    const name = req.body.name?.trim();

    if (!name || name.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Nama sales wajib diisi (maksimal 100 karakter).",
      });
    }

    const duplicate = await pool.query(
      "SELECT id FROM sales WHERE LOWER(name) = LOWER($1)",
      [name],
    );

    if (duplicate.rows.length) {
      return res.status(409).json({
        success: false,
        message: "Nama sales sudah terdaftar.",
      });
    }

    const result = await pool.query(
      `INSERT INTO sales (name)
       VALUES ($1)
       RETURNING id, name, phone, email, is_active`,
      [name],
    );

    res.status(201).json({
      success: true,
      message: "Sales berhasil ditambahkan.",
      sales: result.rows[0],
    });
  } catch (error) {
    console.error("Create sales error:", error.message);

    res.status(500).json({
      success: false,
      message: "Gagal menambahkan sales.",
    });
  }
});

// UBAH nama sales — Super Admin
router.put("/:id", requireRole("super_admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const name = req.body.name?.trim();

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "ID sales tidak valid.",
      });
    }

    if (!name || name.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Nama sales wajib diisi.",
      });
    }

    const duplicate = await pool.query(
      `SELECT id FROM sales
       WHERE LOWER(name) = LOWER($1) AND id <> $2`,
      [name, id],
    );

    if (duplicate.rows.length) {
      return res.status(409).json({
        success: false,
        message: "Nama sales sudah digunakan.",
      });
    }

    const result = await pool.query(
      `UPDATE sales
       SET name = $1, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING id, name, phone, email, is_active`,
      [name, id],
    );

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: "Sales tidak ditemukan.",
      });
    }

    res.json({
      success: true,
      message: "Nama sales berhasil diperbarui.",
      sales: result.rows[0],
    });
  } catch (error) {
    console.error("Update sales error:", error.message);

    res.status(500).json({
      success: false,
      message: "Gagal memperbarui sales.",
    });
  }
});

// AKTIFKAN / NONAKTIFKAN sales — Super Admin
router.patch("/:id/status", requireRole("super_admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { is_active } = req.body;

    if (!Number.isInteger(id) || id <= 0 || typeof is_active !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "Data status sales tidak valid.",
      });
    }

    const result = await pool.query(
      `UPDATE sales
       SET is_active = $1, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING id, name, is_active`,
      [is_active, id],
    );

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: "Sales tidak ditemukan.",
      });
    }

    res.json({
      success: true,
      message: "Status sales berhasil diperbarui.",
      sales: result.rows[0],
    });
  } catch (error) {
    console.error("Update sales status error:", error.message);

    res.status(500).json({
      success: false,
      message: "Gagal mengubah status sales.",
    });
  }
});

// HAPUS sales — Super Admin
router.delete("/:id", requireRole("super_admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "ID sales tidak valid.",
      });
    }

    const assigned = await pool.query(
      "SELECT id FROM projects WHERE sales_id = $1 LIMIT 1",
      [id],
    );

    if (assigned.rows.length) {
      return res.status(409).json({
        success: false,
        message: "Sales masih memiliki histori SPK. Nonaktifkan saja.",
      });
    }

    const result = await pool.query(
      "DELETE FROM sales WHERE id = $1 RETURNING id",
      [id],
    );

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: "Sales tidak ditemukan.",
      });
    }

    res.json({
      success: true,
      message: "Sales berhasil dihapus.",
    });
  } catch (error) {
    console.error("Delete sales error:", error.message);

    res.status(500).json({
      success: false,
      message: "Gagal menghapus sales.",
    });
  }
});

module.exports = router;
