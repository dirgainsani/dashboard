const express = require("express");
const pool = require("../config/database");
const { requireAuth, requireRole } = require("../middleware/auth");

const router = express.Router();

// Semua endpoint proyek wajib login
router.use(requireAuth);

// ==================================
// GET ALL PROJECTS
// ==================================

router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         p.id,
         p.spk_number,
         p.project_name,
         p.client_name,
         p.sales_id,
         s.name AS sales_name,
         p.contract_value,
         p.hpp,
         p.start_date,
         p.deadline,
         p.status,
         p.notes,
         p.created_by,
         p.created_at,
         p.updated_at
       FROM projects p
       LEFT JOIN sales s ON p.sales_id = s.id
       ORDER BY p.id DESC`,
    );

    res.json({
      success: true,
      projects: result.rows,
    });
  } catch (error) {
    console.error("Get projects error:", error.message);

    res.status(500).json({
      success: false,
      message: "Gagal mengambil data proyek.",
    });
  }
});

// ==================================
// CREATE PROJECT
// ==================================

router.post("/", async (req, res) => {
  try {
    const {
      spk_number,
      project_name,
      client_name,
      sales_id,
      contract_value,
      hpp,
      start_date,
      deadline,
      status,
      notes,
    } = req.body;

    if (
      typeof spk_number !== "string" ||
      typeof project_name !== "string" ||
      typeof client_name !== "string" ||
      !spk_number.trim() ||
      !project_name.trim() ||
      !client_name.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Nomor SPK, nama proyek, dan nama klien wajib diisi.",
      });
    }

    const validStatuses = [
      "Persiapan",
      "On Progress",
      "Menunggu BAST",
      "Selesai",
      "Hold",
    ];

    const selectedStatus = status || "Persiapan";

    if (!validStatuses.includes(selectedStatus)) {
      return res.status(400).json({
        success: false,
        message: "Status proyek tidak valid.",
      });
    }

    const contract = Number(contract_value ?? 0);
    const projectHpp = Number(hpp ?? 0);

    if (
      !Number.isFinite(contract) ||
      !Number.isFinite(projectHpp) ||
      contract < 0 ||
      projectHpp < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Nilai kontrak dan HPP harus berupa angka positif atau nol.",
      });
    }

    const selectedSalesId =
      sales_id === null || sales_id === undefined || sales_id === ""
        ? null
        : Number(sales_id);

    if (
      selectedSalesId !== null &&
      (!Number.isInteger(selectedSalesId) || selectedSalesId <= 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "ID sales tidak valid.",
      });
    }

    if (selectedSalesId !== null) {
      const salesCheck = await pool.query(
        "SELECT id FROM sales WHERE id = $1 AND is_active = TRUE",
        [selectedSalesId],
      );

      if (salesCheck.rows.length === 0) {
        return res.status(400).json({
          success: false,
          message: "Sales tidak ditemukan atau tidak aktif.",
        });
      }
    }

    const result = await pool.query(
      `INSERT INTO projects (
         spk_number,
         project_name,
         client_name,
         sales_id,
         contract_value,
         hpp,
         start_date,
         deadline,
         status,
         notes,
         created_by
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        spk_number.trim(),
        project_name.trim(),
        client_name.trim(),
        selectedSalesId,
        contract,
        projectHpp,
        start_date || null,
        deadline || null,
        selectedStatus,
        notes || null,
        req.session.user.id,
      ],
    );

    res.status(201).json({
      success: true,
      message: "Proyek berhasil ditambahkan.",
      project: result.rows[0],
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "Nomor SPK sudah digunakan.",
      });
    }

    if (error.code === "23503") {
      return res.status(400).json({
        success: false,
        message: "Data relasi tidak ditemukan.",
      });
    }

    console.error("Create project error:", error.message);

    res.status(500).json({
      success: false,
      message: "Gagal menambahkan proyek.",
    });
  }
});

// ==================================
// UPDATE PROJECT
// ==================================

router.put("/:id", async (req, res) => {
  try {
    const projectId = Number(req.params.id);

    if (!Number.isInteger(projectId) || projectId <= 0) {
      return res.status(400).json({
        success: false,
        message: "ID proyek tidak valid.",
      });
    }

    const {
      spk_number,
      project_name,
      client_name,
      sales_id,
      contract_value,
      hpp,
      start_date,
      deadline,
      status,
      notes,
    } = req.body;

    if (
      typeof spk_number !== "string" ||
      typeof project_name !== "string" ||
      typeof client_name !== "string" ||
      !spk_number.trim() ||
      !project_name.trim() ||
      !client_name.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Nomor SPK, nama proyek, dan nama klien wajib diisi.",
      });
    }

    const validStatuses = [
      "Persiapan",
      "On Progress",
      "Menunggu BAST",
      "Selesai",
      "Hold",
    ];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status proyek tidak valid.",
      });
    }

    const contract = Number(contract_value ?? 0);
    const projectHpp = Number(hpp ?? 0);

    if (
      !Number.isFinite(contract) ||
      !Number.isFinite(projectHpp) ||
      contract < 0 ||
      projectHpp < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Nilai kontrak dan HPP harus berupa angka positif atau nol.",
      });
    }

    const selectedSalesId =
      sales_id === null || sales_id === undefined || sales_id === ""
        ? null
        : Number(sales_id);

    if (
      selectedSalesId !== null &&
      (!Number.isInteger(selectedSalesId) || selectedSalesId <= 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "ID sales tidak valid.",
      });
    }

    if (selectedSalesId !== null) {
      const salesCheck = await pool.query(
        "SELECT id FROM sales WHERE id = $1 AND is_active = TRUE",
        [selectedSalesId],
      );

      if (salesCheck.rows.length === 0) {
        return res.status(400).json({
          success: false,
          message: "Sales tidak ditemukan atau tidak aktif.",
        });
      }
    }

    const result = await pool.query(
      `UPDATE projects
       SET spk_number = $1,
           project_name = $2,
           client_name = $3,
           sales_id = $4,
           contract_value = $5,
           hpp = $6,
           start_date = $7,
           deadline = $8,
           status = $9,
           notes = $10,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $11
       RETURNING *`,
      [
        spk_number.trim(),
        project_name.trim(),
        client_name.trim(),
        selectedSalesId,
        contract,
        projectHpp,
        start_date || null,
        deadline || null,
        status,
        notes || null,
        projectId,
      ],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Proyek tidak ditemukan.",
      });
    }

    res.json({
      success: true,
      message: "Proyek berhasil diperbarui.",
      project: result.rows[0],
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "Nomor SPK sudah digunakan.",
      });
    }

    console.error("Update project error:", error.message);

    res.status(500).json({
      success: false,
      message: "Gagal memperbarui proyek.",
    });
  }
});

// ==================================
// DELETE PROJECT
// SUPER ADMIN ONLY
// ==================================

router.delete("/:id", requireRole("super_admin"), async (req, res) => {
  try {
    const projectId = Number(req.params.id);

    if (!Number.isInteger(projectId) || projectId <= 0) {
      return res.status(400).json({
        success: false,
        message: "ID proyek tidak valid.",
      });
    }

    const result = await pool.query(
      `DELETE FROM projects
       WHERE id = $1
       RETURNING id`,
      [projectId],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Proyek tidak ditemukan.",
      });
    }

    res.json({
      success: true,
      message: "Proyek berhasil dihapus.",
    });
  } catch (error) {
    console.error("Delete project error:", error.message);

    res.status(500).json({
      success: false,
      message: "Gagal menghapus proyek.",
    });
  }
});

module.exports = router;
