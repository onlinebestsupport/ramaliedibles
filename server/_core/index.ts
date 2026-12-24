import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { ENV } from "./env";
import { initializeOAuth } from "./oauth";
import { appRouter } from "../routers";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

initializeOAuth();

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "ramaliedibles",
    env: ENV.NODE_ENV,
    timestamp: new Date().toISOString(),
  });
});

// Inline empty context to bypass missing createContext export
app.use(
  "/api/trpc",
  createExpressMiddleware({
    router: appRouter,
    createContext: () => ({}),
  })
);

const clientDist = path.resolve(__dirname, "../../dist/public");
app.use(express.static(clientDist));

app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api")) return next();
  res.sendFile(path.join(clientDist, "index.html"));
});

const port = ENV.PORT || 8080;

app.listen(port, "0.0.0.0", () => {
  console.log(`[Oil Ledger] Server listening on port ${port}`);
});
