import "server-only";

export interface ServerEnv {
  /** Optional server token used for anonymous public analysis. Should have public-only access. */
  publicToken: string | null;
  githubClientId: string | null;
  githubClientSecret: string | null;
  sessionSecret: string | null;
  appUrl: string | null;
  authEnabled: boolean;
  apiRateLimitPerMinute: number;
}

let cached: ServerEnv | null = null;

export function serverEnv(): ServerEnv {
  if (cached && process.env.NODE_ENV === "production") return cached;
  const clientId = process.env.GITHUB_CLIENT_ID?.trim() || null;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim() || null;
  const sessionSecret = process.env.SESSION_SECRET?.trim() || null;
  cached = {
    publicToken: process.env.GITHUB_PUBLIC_TOKEN?.trim() || null,
    githubClientId: clientId,
    githubClientSecret: clientSecret,
    sessionSecret: sessionSecret && sessionSecret.length >= 32 ? sessionSecret : null,
    appUrl: process.env.APP_URL?.trim().replace(/\/+$/, "") || null,
    authEnabled: Boolean(clientId && clientSecret && sessionSecret && sessionSecret.length >= 32),
    apiRateLimitPerMinute: Number(process.env.API_RATE_LIMIT_PER_MINUTE) > 0 ? Number(process.env.API_RATE_LIMIT_PER_MINUTE) : 600,
  };
  return cached;
}
