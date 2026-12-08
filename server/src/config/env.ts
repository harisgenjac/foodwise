import { APP_TIMEZONE } from "../utils/dates.js";
import { validatePassword } from "../utils/accounts.js";

// The environment the server needs, checked once at startup (server.ts and the release script),
// so a deploy with a missing or wrong variable stops with a clear message instead of failing on
// the first request. In production every variable below is required; in development and tests
// only DATABASE_URL and JWT_SECRET are (the rest have local defaults).

export class EnvConfigError extends Error {}

export const MIN_JWT_SECRET_LENGTH = 32;
export const MIN_JOBS_TOKEN_LENGTH = 32;

const read = (env: NodeJS.ProcessEnv, name: string): string | null => {
  const value = env[name]?.trim();
  return value ? value : null;
};

// http://localhost or 127.0.0.1: a production build run on a developer's machine.
const isLocalUrl = (value: string) => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(value);

const isHttpUrl = (value: string) => {
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && url.pathname === "/" && !url.search && !url.hash;
  } catch {
    return false;
  }
};

// Every problem found, one line each (empty when the environment is fine).
export const envProblems = (env: NodeJS.ProcessEnv = process.env): string[] => {
  const problems: string[] = [];
  const production = env.NODE_ENV === "production";

  if (!read(env, "DATABASE_URL")) problems.push("DATABASE_URL is required (the PostgreSQL connection string).");

  const jwtSecret = read(env, "JWT_SECRET");
  if (!jwtSecret) {
    problems.push("JWT_SECRET is required.");
  } else if (production && jwtSecret.length < MIN_JWT_SECRET_LENGTH) {
    problems.push(`JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters long in production.`);
  }

  const demoMode = read(env, "DEMO_MODE");
  if (demoMode !== null && demoMode !== "true" && demoMode !== "false") {
    problems.push(`DEMO_MODE must be "true" or "false", got "${demoMode}".`);
  }
  if (demoMode === "true") {
    const passwordError = validatePassword(env.DEMO_PASSWORD);
    if (passwordError) problems.push(`DEMO_PASSWORD is missing or not valid (required with DEMO_MODE=true): ${passwordError}`);
  }

  const port = read(env, "PORT");
  if (port !== null && !(/^\d+$/.test(port) && Number(port) >= 1 && Number(port) <= 65535)) {
    problems.push(`PORT must be a port number (1-65535), got "${port}".`);
  }

  const appUrl = read(env, "APP_URL");
  if (appUrl !== null && !isHttpUrl(appUrl)) {
    problems.push(`APP_URL must be the site's origin, e.g. https://example.onrender.com (no path), got "${appUrl}".`);
  } else if (appUrl !== null && appUrl.endsWith("/")) {
    // The browser's Origin header never ends in "/": with one, every write request would be refused.
    problems.push(`APP_URL must not end with "/", got "${appUrl}".`);
  }

  const jobsToken = read(env, "JOBS_TOKEN");
  if (jobsToken !== null && jobsToken.length < MIN_JOBS_TOKEN_LENGTH) {
    problems.push(`JOBS_TOKEN must be at least ${MIN_JOBS_TOKEN_LENGTH} characters long.`);
  }

  // Render sets RENDER on its services. Without NODE_ENV=production the server would run there as a
  // development server (no secure cookie, no client build served, the mock courier's dev routes).
  if (read(env, "RENDER") && !production) problems.push("NODE_ENV must be production on Render.");

  if (production) {
    // Every rate limit off (login and password included) is for the e2e tests only.
    if (read(env, "DISABLE_RATE_LIMITS") === "true") problems.push("DISABLE_RATE_LIMITS must not be true in production.");
    if (!port) problems.push("PORT is required in production.");
    if (!appUrl) problems.push("APP_URL is required in production (the site's public origin, e.g. https://example.onrender.com).");
    else if (!appUrl.startsWith("https://") && !isLocalUrl(appUrl.replace(/\/+$/, ""))) problems.push("APP_URL must use https in production.");
    if (demoMode === null) problems.push('DEMO_MODE is required in production ("true" on the public demo site, otherwise "false").');
    if (!jobsToken) problems.push("JOBS_TOKEN is required in production (the bearer token of POST /internal/jobs/:name).");
    // Node reads TZ for every Date it formats or builds from local parts: set to the business time
    // zone, nothing depends on the host's (UTC on most hosts). Another zone only warns (envWarnings):
    // the database's times are read in APP_TIMEZONE whatever the process's zone (config/db.ts).
    if (!read(env, "TZ")) problems.push(`TZ is required in production (${APP_TIMEZONE}, the business time zone).`);
  }
  return problems;
};

// Settings that work but are not the intended ones, logged at startup.
export const envWarnings = (env: NodeJS.ProcessEnv = process.env): string[] => {
  const warnings: string[] = [];
  const tz = read(env, "TZ");
  if (env.NODE_ENV === "production" && tz && tz !== APP_TIMEZONE) {
    warnings.push(`TZ is ${tz}, not ${APP_TIMEZONE}. Times stay right (the database's are read in ${APP_TIMEZONE}), but set TZ=${APP_TIMEZONE}.`);
  }
  return warnings;
};

// Throws EnvConfigError listing every problem.
export const validateEnv = (env: NodeJS.ProcessEnv = process.env) => {
  const problems = envProblems(env);
  if (problems.length > 0) {
    throw new EnvConfigError(`Environment not valid:\n- ${problems.join("\n- ")}`);
  }
  for (const warning of envWarnings(env)) console.warn(`Warning: ${warning}`);
};
