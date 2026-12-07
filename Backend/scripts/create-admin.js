require("dotenv").config();

const bcrypt = require("bcrypt");
const pool = require("../config/database");

async function createAdmin() {
  try {
    const name = "Super Admin";
    const username = "admin";
    const password = process.env.ADMIN_PASSWORD;

    if (!password || password.length < 6) {
      throw new Error("Password wajib tersedia dan minimal 6 karakter.");
    }

    const existing = await pool.query(
      "SELECT id FROM users WHERE username = $1",
      [username],
    );

    if (existing.rows.length > 0) {
      console.log("Akun admin sudah tersedia. Tidak ada perubahan.");
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 6);

    await pool.query(
      `INSERT INTO users (name, username, password, role)
       VALUES ($1, $2, $3, $4)`,
      [name, username, hashedPassword, "super_admin"],
    );

    console.log("Super Admin berhasil dibuat!");
    console.log("Username: admin");
    console.log("Role: super_admin");
  } catch (error) {
    console.error("Gagal membuat admin:", error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

createAdmin();
