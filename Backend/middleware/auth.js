const pool = require("../config/database");

async function loadSessionUser(req, res, next) {
  try {
    if (!req.session || !req.session.user) {
      return res.status(401).json({
        success: false,
        message: "Silakan login terlebih dahulu.",
      });
    }

    const result = await pool.query(
      `SELECT id, name, username, role, is_active
       FROM users
       WHERE id = $1`,
      [req.session.user.id],
    );

    if (result.rows.length === 0 || !result.rows[0].is_active) {
      return req.session.destroy(() => {
        res.clearCookie("projecttrack.sid", {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
        });

        return res.status(401).json({
          success: false,
          message:
            "Akun tidak aktif atau tidak ditemukan. Silakan login kembali.",
        });
      });
    }

    const user = result.rows[0];

    // Perbarui informasi pengguna di session
    req.session.user = {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
    };

    req.currentUser = req.session.user;

    next();
  } catch (error) {
    console.error("Authentication middleware error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Gagal memverifikasi sesi pengguna.",
    });
  }
}

function requireAuth(req, res, next) {
  return loadSessionUser(req, res, next);
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    loadSessionUser(req, res, (error) => {
      if (error) return next(error);

      const userRole = req.currentUser.role;

      if (!allowedRoles.includes(userRole)) {
        return res.status(403).json({
          success: false,
          message: "Anda tidak memiliki izin untuk mengakses fitur ini.",
        });
      }

      next();
    });
  };
}

module.exports = {
  requireAuth,
  requireRole,
};
