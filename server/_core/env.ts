import "dotenv/config";

export const ENV = {
  NODE_ENV: process.env.NODE_ENV ?? "production",
  PORT: Number(process.env.PORT ?? 8080),
  DATABASE_URL: process.env.DATABASE_URL ?? "",
  JWT_SECRET: process.env.JWT_SECRET ?? "railway-local-secret",
  SESSION_SECRET: process.env.SESSION_SECRET ?? "railway-local-session-secret",
};
