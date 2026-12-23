import "dotenv/config";
import mysql from "mysql2/promise";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

async function initializeSchema() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required. Reference the Railway MySQL service; do not use a filesystem path.");
  }
  let connection;
  for (let attempt = 1; attempt <= 30; attempt++) {
    try {
      connection = await mysql.createConnection({
        uri: process.env.DATABASE_URL,
        multipleStatements: true,
        connectTimeout: 3000,
      });
      break;
    } catch {
      // Never print the URL, password, or raw connection error.
      console.warn(`[Railway] Waiting for MySQL (${attempt}/30).`);
      if (attempt < 30) await delay(2000);
    }
  }
  if (!connection) throw new Error("MySQL is unavailable. Check service variables and private networking.");
  try {
    const schema = await readFile(new URL("../drizzle/recovered-schema.sql", import.meta.url), "utf8");
    await connection.query(schema);
    console.log("[Railway] Schema ready. Existing tables and business records were preserved.");
  } catch {
    throw new Error("Schema initialization failed. Check MySQL compatibility and database user permissions.");
  } finally {
    await connection.end();
  }
}

try {
  await initializeSchema();
  if (!process.argv.includes("--schema-only")) {
    console.warn("[Railway] This source still uses Manus sign-in. Replace authentication before business use on a Railway domain.");
    const child = spawn(process.execPath, ["dist/index.js"], {
      cwd: new URL("..", import.meta.url),
      stdio: "inherit",
      env: { ...process.env, NODE_ENV: "production" },
    });
    for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => child.kill(signal));
    child.on("error", () => {
      console.error("[Railway] Could not start the server. Confirm that the production build exists.");
      process.exit(1);
    });
    child.on("exit", (code, signal) => process.exit(code ?? (signal === "SIGTERM" ? 0 : 1)));
  }
} catch (error) {
  console.error(`[Railway] ${error.message}`);
  process.exit(1);
}
