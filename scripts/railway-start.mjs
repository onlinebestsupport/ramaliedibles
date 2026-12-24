import { spawn } from "node:child_process";

console.log("[railway-start] Waiting for DATABASE_URL...");
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing!");
  process.exit(1);
}

console.log("[railway-start] Starting production server...");
const child = spawn("node", ["dist/index.js"], {
  stdio: "inherit",
  env: process.env,
});

child.on("exit", (code) => process.exit(code ?? 0));
