import "dotenv/config";
import express from "express";
import cookieParser from "cookie-parser";
import path from "node:path";
import fs from "node:fs";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { ENV } from "./env";
import { initializeOAuth } from "./oauth";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveProductImage } from "../erp/media";

const app = express();

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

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

// Product images live in MySQL so Railway's ephemeral filesystem is not used.
app.get("/api/product-images/:id", (req, res) => {
  void serveProductImage(req, res);
});

// tRPC API with real cookie-based session
app.use(
  "/api/trpc",
  createExpressMiddleware({
    router: appRouter,
    createContext,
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
