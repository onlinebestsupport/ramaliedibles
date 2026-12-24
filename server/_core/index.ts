import "dotenv/config";
import express from "express";
import { ENV } from "./_core/env";
import { initializeOAuth } from "./_core/oauth";

const app = express();

app.use(express.json());

initializeOAuth();

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "ramaliedibles", env: ENV.NODE_ENV });
});

app.listen(ENV.PORT, "0.0.0.0", () => {
  console.log(`Server listening on port ${ENV.PORT}`);
});
