import bcrypt from "bcryptjs";
import mysql from "mysql2/promise";

const email = process.env.ADMIN_EMAIL || "admin@ramaliedibles.local";
const password = process.env.ADMIN_PASSWORD || "ChangeMe123!";
const name = process.env.ADMIN_NAME || "Railway Admin";

async function main() {
  const conn = await mysql.createConnection(process.env.DATABASE_URL);
  const hash = await bcrypt.hash(password, 10);

  const [rows] = await conn.query("SELECT id FROM users WHERE email = ?", [email]);

  if (rows.length > 0) {
    await conn.query(
      "UPDATE users SET passwordHash = ?, role = 'admin', name = ? WHERE email = ?",
      [hash, name, email]
    );
    console.log(`[seed-admin] Updated existing admin: ${email}`);
  } else {
    await conn.query(
      `INSERT INTO users (openId, name, email, passwordHash, loginMethod, role)
       VALUES (?, ?, ?, ?, 'password', 'admin')`,
      [`local-${Date.now()}`, name, email, hash]
    );
    console.log(`[seed-admin] Created new admin: ${email}`);
  }

  await conn.end();
}

main().catch((err) => {
  console.error("[seed-admin] Error:", err);
  process.exit(1);
});
