import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const ENV = {
  NODE_ENV: process.env.NODE_ENV ?? "development",
  PORT: Number(process.env.PORT ?? 8080),
  DATABASE_URL: required("DATABASE_URL"),
  JWT_SECRET: process.env.JWT_SECRET ?? "railway-local-dev-secret",
  SESSION_SECRET: process.env.SESSION_SECRET ?? "railway-local-dev-session-secret",
  // Manus variables intentionally removed
  MANUS_OAUTH_API_URL: "",
  MANUS_OAUTH_PORTAL_URL: "",
  MANUS_PROJECT_ID: "",
  MANUS_JWT_SECRET: "",
};
