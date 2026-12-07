import { rateLimit, ipKeyGenerator, MemoryStore, MINUTE, HOUR } from "express-rate-limit";
import type { Request, Response } from "express";
import { normalizeEmail } from "../utils/accounts.js";
import { isDemoMode } from "../utils/demo.js";

type RateLimits = {
  api: number; // per IP, every 15 minutes
  login: number; // failed logins per IP and email, every 15 minutes
  password: number; // password changes and resets per user, every 15 minutes
  upload: number; // logo uploads and CSV imports per user, every hour
  forgotPassword: number; // reset link requests per IP, every hour
  jobs: number; // job trigger calls (POST /internal/jobs/:name) per IP, every 15 minutes, before the token check
  readiness: number; // GET /readyz per IP, every 15 minutes (it queries the database and would keep Neon awake)
};

// The app polls notifications every 50 s and a page loads several endpoints at once, so the
// general limit stays far above normal use.
const DEFAULT_RATE_LIMITS: RateLimits = { api: 1000, login: 10, password: 10, upload: 30, forgotPassword: 10, jobs: 20, readiness: 30 };

// Only on the public demo site (DEMO_MODE=true), on top of the limits above: every visitor shares the
// same demo accounts, so these count per IP and user together (per user alone, one visitor would use
// up everyone's limit). Creating things, every hour, and all logins per IP every 15 minutes.
type DemoRateLimits = {
  login: number; // every login attempt per IP, every 15 minutes
  products: number; // new products and CSV imports
  orders: number;
  branches: number;
  reports: number; // report requests (stores, restaurants and headquarters)
  donations: number;
  creditRequests: number; // plan and top-up requests (stores and headquarters for branches)
  adminCreate: number; // new users, companies and announcements
  upload: number; // logo and image uploads and CSV imports
};

const DEFAULT_DEMO_RATE_LIMITS: DemoRateLimits = {
  login: 30,
  products: 60,
  orders: 30,
  branches: 10,
  reports: 20,
  donations: 30,
  creditRequests: 20,
  adminCreate: 20,
  upload: 20,
};

const ip = (req: Request) => ipKeyGenerator(req.ip ?? "");
// Behind authenticate, so the user is known; the IP is only a fallback.
const userKey = (req: Request) => (req.user ? `user:${req.user.id}` : ip(req));
const ipAndUserKey = (req: Request) => `${ip(req)}:user:${req.user?.id ?? ""}`;
const loginKey = (req: Request) => {
  const email = typeof req.body?.email === "string" ? normalizeEmail(req.body.email) : "";
  return `${ip(req)}:${email}`;
};

const tooMany = (_req: Request, res: Response) =>
  res.status(429).json({ error: "Too many requests. Please try again later." });

// Over the forgot password limit the answer is the normal one and nothing is sent, so the limit
// tells nobody anything about the account.
export const FORGOT_PASSWORD_MESSAGE =
  "If an account exists for this email, we sent a link to set a new password.";
const sameAsForgotPassword = (_req: Request, res: Response) =>
  res.status(200).json({ message: FORGOT_PASSWORD_MESSAGE });

// The stores are kept, so tests can start every case with empty counters.
export const createRateLimiters = (
  limits: RateLimits,
  enabled: boolean,
  demoLimits: DemoRateLimits = DEFAULT_DEMO_RATE_LIMITS,
) => {
  const stores: MemoryStore[] = [];
  const limiter = (
    identifier: string,
    windowMs: number,
    limit: number,
    keyGenerator: (req: Request) => string,
    skipSuccessfulRequests = false,
    handler = tooMany,
    demoOnly = false,
  ) => {
    const store = new MemoryStore();
    stores.push(store);
    return rateLimit({
      windowMs,
      limit,
      keyGenerator,
      skipSuccessfulRequests,
      store,
      identifier,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      handler,
      // isDemoMode is read per request, so tests can switch it.
      skip: () => !enabled || (demoOnly && !isDemoMode()),
    });
  };

  const demoLimiter = (
    identifier: string,
    windowMs: number,
    limit: number,
    keyGenerator: (req: Request) => string,
  ) => limiter(identifier, windowMs, limit, keyGenerator, false, tooMany, true);

  return {
    api: limiter("api", 15 * MINUTE, limits.api, ip),
    // Only failed attempts count: a successful login gives its slot back.
    login: limiter("login", 15 * MINUTE, limits.login, loginKey, true),
    password: limiter("password", 15 * MINUTE, limits.password, userKey),
    upload: limiter("upload", HOUR, limits.upload, userKey),
    forgotPassword: limiter("forgotPassword", HOUR, limits.forgotPassword, ip, false, sameAsForgotPassword),
    jobs: limiter("jobs", 15 * MINUTE, limits.jobs, ip),
    readiness: limiter("readiness", 15 * MINUTE, limits.readiness, ip),
    demo: {
      login: demoLimiter("demoLogin", 15 * MINUTE, demoLimits.login, ip),
      products: demoLimiter("demoProducts", HOUR, demoLimits.products, ipAndUserKey),
      orders: demoLimiter("demoOrders", HOUR, demoLimits.orders, ipAndUserKey),
      branches: demoLimiter("demoBranches", HOUR, demoLimits.branches, ipAndUserKey),
      reports: demoLimiter("demoReports", HOUR, demoLimits.reports, ipAndUserKey),
      donations: demoLimiter("demoDonations", HOUR, demoLimits.donations, ipAndUserKey),
      creditRequests: demoLimiter("demoCreditRequests", HOUR, demoLimits.creditRequests, ipAndUserKey),
      adminCreate: demoLimiter("demoAdminCreate", HOUR, demoLimits.adminCreate, ipAndUserKey),
      upload: demoLimiter("demoUpload", HOUR, demoLimits.upload, ipAndUserKey),
    },
    reset: () => Promise.all(stores.map((store) => store.resetAll())),
  };
};

// The limits are off under Vitest (NODE_ENV=test), so the other test files never hit them;
// tests/rateLimit.test.ts swaps in low, enabled limiters. The e2e server turns them off with
// DISABLE_RATE_LIMITS=true; never set it on a real deployment.
const disabledByEnv = process.env.DISABLE_RATE_LIMITS === "true";
if (disabledByEnv && process.env.NODE_ENV !== "test") {
  console.warn("Rate limits are disabled (DISABLE_RATE_LIMITS=true).");
}
export const rateLimiters = createRateLimiters(
  DEFAULT_RATE_LIMITS,
  process.env.NODE_ENV !== "test" && !disabledByEnv,
);
