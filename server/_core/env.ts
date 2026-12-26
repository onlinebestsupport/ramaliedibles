import "dotenv/config";

export const ENV = {
  NODE_ENV: process.env.NODE_ENV ?? "production",
  PORT: Number(process.env.PORT ?? 8080),
  DATABASE_URL: process.env.DATABASE_URL ?? "",
  JWT_SECRET: process.env.JWT_SECRET ?? "railway-local-secret",
  SESSION_SECRET: process.env.SESSION_SECRET ?? "railway-local-session-secret",
  // Optional legacy Manus helpers remain disabled unless their own values are set.
  // Railway email/password authentication continues to use JWT_SECRET above.
  get appId() {
    return (
      process.env.MANUS_PROJECT_ID ??
      process.env.VITE_APP_ID ??
      process.env.APP_ID ??
      ""
    );
  },
  get oAuthServerUrl() {
    return (
      process.env.MANUS_OAUTH_API_URL ?? process.env.OAUTH_SERVER_URL ?? ""
    );
  },
  get ownerOpenId() {
    return process.env.OWNER_OPEN_ID ?? "";
  },
  get cookieSecret() {
    return (
      process.env.MANUS_JWT_SECRET ??
      process.env.JWT_SECRET ??
      process.env.SESSION_SECRET ??
      ""
    );
  },
  get forgeApiUrl() {
    return (
      process.env.MANUS_API_URL ?? process.env.BUILT_IN_FORGE_API_URL ?? ""
    );
  },
  get forgeApiKey() {
    return (
      process.env.MANUS_API_KEY ?? process.env.BUILT_IN_FORGE_API_KEY ?? ""
    );
  },
};
