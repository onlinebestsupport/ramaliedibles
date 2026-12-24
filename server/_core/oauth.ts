// Manus OAuth removed for Railway deployment.
// Replace this with email/password or external auth provider when ready.

export function initializeOAuth(): void {
  console.log("[OAuth] Manus OAuth disabled (Railway deployment).");
}

export async function getOAuthUser(_req: any): Promise<null> {
  return null;
}

export function getLoginUrl(): string {
  return "/login";
}
