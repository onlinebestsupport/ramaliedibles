import { spawn } from "node:child_process";

const schemaOnly = process.argv.includes("--schema-only");

console.log("[railway-start] Checking DATABASE_URL...");
if (!process.env.DATABASE_URL) {
  console.error("[railway-start] ERROR: DATABASE_URL is missing!");
  process.exit(1);
}

async function waitForDatabase(retries = 20) {
  for (let i = 0; i < retries; i++) {
    try {
      console.log(`[railway-start] Waiting for database (${i + 1}/${retries})...`);
      const { default: mysql } = await import("mysql2/promise");
      const conn = await mysql.createConnection(process.env.DATABASE_URL);
      await conn.ping();
      await conn.end();
      console.log("[railway-start] Database is ready.");
      return;
    } catch (err) {
      console.log(`[railway-start] Database not ready: ${err.message}`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error("Database not reachable");
}

async function runSchemaInit() {
  console.log("[railway-start] Initializing schema...");
  // If your repo has a drizzle push or SQL init file, run it here:
  const init = spawn("npx", ["drizzle-kit", "push", "--force"], {
    stdio: "inherit",
    env: process.env,
  });
  await new Promise((resolve, reject) => {
    init.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Schema init failed with code ${code}`));
    });
  });
  console.log("[railway-start] Schema ready.");
}

async function main() {
  await waitForDatabase();
  await runSchemaInit();

  if (schemaOnly) {
    console.log("[railway-start] --schema-only complete. Exiting.");
    process.exit(0);
  }

  console.log("[railway-start] Starting production server...");
  const child = spawn("node", ["dist/index.js"], {
    stdio: "inherit",
    env: process.env,
  });
  child.on("exit", (code) => process.exit(code ?? 0));
}

main().catch((err) => {
  console.error("[railway-start] Fatal:", err);
  process.exit(1);
});
