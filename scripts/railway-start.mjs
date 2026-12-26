import { spawn } from "node:child_process";

// The legacy flag now performs a read-only connectivity check, never schema DDL.
const checkOnly = process.argv.includes("--check-db") || process.argv.includes("--schema-only");

if (!process.env.DATABASE_URL) {
  console.error("[railway-start] ERROR: DATABASE_URL is missing!");
  process.exit(1);
}

async function waitForDatabase(retries = 20) {
  const { default: mysql } = await import("mysql2/promise");
  for (let i = 0; i < retries; i++) {
    let conn;
    try {
      console.log(`[railway-start] Waiting for database (${i + 1}/${retries})...`);
      conn = await mysql.createConnection(process.env.DATABASE_URL);
      await conn.ping();
      console.log("[railway-start] Database is ready.");
      return;
    } catch (err) {
      // Connection errors can contain credentials; only log their non-secret code.
      console.log(`[railway-start] Database not ready (${err.code || "connection error"}).`);
      if (i + 1 < retries) await new Promise((resolve) => setTimeout(resolve, 2000));
    } finally {
      if (conn) await conn.end().catch(() => {});
    }
  }
  throw new Error("Database not reachable after readiness checks");
}

async function main() {
  await waitForDatabase();
  if (checkOnly) {
    console.log("[railway-start] Database connectivity check complete. No schema changes were made.");
    return;
  }

  console.log("[railway-start] Starting production server...");
  const child = spawn(process.execPath, ["dist/index.js"], {
    stdio: "inherit",
    env: process.env,
  });
  for (const signal of ["SIGTERM", "SIGINT"]) {
    process.on(signal, () => child.kill(signal));
  }
  child.on("error", (err) => {
    console.error(`[railway-start] Server launch failed (${err.code || "spawn error"}).`);
    process.exit(1);
  });
  child.on("exit", (code, signal) => process.exit(code ?? (signal === "SIGTERM" ? 143 : 1)));
}

main().catch(() => {
  console.error("[railway-start] Startup failed. Check the database connection and deployment configuration.");
  process.exit(1);
});
