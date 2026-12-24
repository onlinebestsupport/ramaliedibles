import "dotenv/config";
import express from "express";
import path from "node:path";
import fs from "node:fs";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { ENV } from "./env";
import { initializeOAuth } from "./oauth";
import { appRouter } from "../routers";
import type { User } from "../../drizzle/schema";

const app = express();

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

// Manus OAuth disabled safely for Railway
initializeOAuth();

// Railway health check
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "ramaliedibles",
    env: ENV.NODE_ENV,
    timestamp: new Date().toISOString(),
  });
});

// Debug static check
const clientDist = path.resolve(process.cwd(), "dist/public");
app.get("/api/debug-static", (_req, res) => {
  res.json({
    clientDist,
    exists: fs.existsSync(clientDist),
    hasIndex: fs.existsSync(path.join(clientDist, "index.html")),
  });
});

// Default admin user matching drizzle/schema.ts User type exactly
const now = new Date();
const adminUser: User = {
  id: 1,
  openId: "railway-admin",
  name: "Railway Admin",
  email: "admin@ramaliedibles.local",
  loginMethod: "local",
  role: "admin",
  createdAt: now,
  updatedAt: now,
  lastSignedIn: now,
};

// tRPC API with admin session
app.use(
  "/api/trpc",
  createExpressMiddleware({
    router: appRouter,
    createContext: () =>
      ({
        req: null,
        res: null,
        user: adminUser,
      }) as any,
  })
);

// Serve built React frontend
app.use(express.static(clientDist));

// SPA fallback for React Router (excluding /api routes)
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api")) return next();
  const indexFile = path.join(clientDist, "index.html");
  if (!fs.existsSync(indexFile)) {
    return res.status(404).send(`Frontend build not found at ${indexFile}`);
  }
  res.sendFile(indexFile);
});

const port = ENV.PORT || 8080;

app.listen(port, "0.0.0.0", () => {
  console.log(`[Oil Ledger] Server listening on port ${port}`);
  console.log(`[Oil Ledger] Serving static files from: ${clientDist}`);
});
