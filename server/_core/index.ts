import "dotenv/config";
import express from "express";
import path from "node:path";
import fs from "node:fs";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { ENV } from "./env";
import { initializeOAuth } from "./oauth";
import { appRouter } from "../routers";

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

// Full owner/admin user session for Railway (unlocks all ERP sections)
const ownerUser = {
  id: 1,
  openId: "railway-owner",
  email: "owner@ramaliedibles.local",
  name: "Railway Owner",
  role: "owner",
  staffRole: "owner",
  isAdmin: true,
  isOwner: true,
  loginMethod: "local",
  permissions: [
    "all",
    "admin",
    "owner",
    "sales",
    "purchases",
    "inventory",
    "production",
    "reports",
    "settings",
    "users",
    "billing",
    "gst",
  ],
  createdAt: new Date(),
  updatedAt: new Date(),
  lastSignedIn: new Date(),
};

// tRPC API with owner session
app.use(
  "/api/trpc",
  createExpressMiddleware({
    router: appRouter,
    createContext: () =>
      ({
        user: ownerUser,
        staff: ownerUser,
        session: { user: ownerUser },
        req: null,
        res: null,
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
