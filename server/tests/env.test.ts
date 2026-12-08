import { envProblems, envWarnings, validateEnv } from "../src/config/env.js";

// The startup check of the environment (config/env.ts).
const PRODUCTION = {
  NODE_ENV: "production",
  PORT: "10000",
  DATABASE_URL: "postgresql://user:pass@ep-example.eu-central-1.aws.neon.tech/app?sslmode=require",
  JWT_SECRET: "x".repeat(48),
  APP_URL: "https://josvrijedi.onrender.com",
  TZ: "Europe/Sarajevo",
  DEMO_MODE: "true",
  DEMO_PASSWORD: "demo-password",
  JOBS_TOKEN: "t".repeat(40),
};

describe("envProblems", () => {
  it("accepts a complete production environment", () => {
    expect(envProblems(PRODUCTION)).toEqual([]);
    expect(envProblems({ ...PRODUCTION, DEMO_MODE: "false", DEMO_PASSWORD: "" })).toEqual([]);
  });

  it("needs only DATABASE_URL and JWT_SECRET outside production", () => {
    expect(envProblems({ DATABASE_URL: "postgres://localhost/db", JWT_SECRET: "short" })).toEqual([]);
    expect(envProblems({})).toEqual(["DATABASE_URL is required (the PostgreSQL connection string).", "JWT_SECRET is required."]);
  });

  it("lists every missing production variable", () => {
    expect(envProblems({ NODE_ENV: "production" })).toEqual([
      "DATABASE_URL is required (the PostgreSQL connection string).",
      "JWT_SECRET is required.",
      "PORT is required in production.",
      "APP_URL is required in production (the site's public origin, e.g. https://example.onrender.com).",
      'DEMO_MODE is required in production ("true" on the public demo site, otherwise "false").',
      "JOBS_TOKEN is required in production (the bearer token of POST /internal/jobs/:name).",
      "TZ is required in production (Europe/Sarajevo, the business time zone).",
    ]);
  });

  it.each([
    [{ JWT_SECRET: "too-short" }, "JWT_SECRET must be at least 32 characters long in production."],
    [{ JOBS_TOKEN: "short" }, "JOBS_TOKEN must be at least 32 characters long."],
    [{ APP_URL: "http://josvrijedi.onrender.com" }, "APP_URL must use https in production."],
    [{ APP_URL: "https://josvrijedi.onrender.com/app" }, expect.stringMatching(/^APP_URL must be the site's origin/)],
    [{ DEMO_MODE: "yes" }, 'DEMO_MODE must be "true" or "false", got "yes".'],
    [{ DEMO_PASSWORD: "" }, expect.stringMatching(/^DEMO_PASSWORD is missing or not valid/)],
    [{ PORT: "http" }, 'PORT must be a port number (1-65535), got "http".'],
    [{ APP_URL: "https://josvrijedi.onrender.com/" }, 'APP_URL must not end with "/", got "https://josvrijedi.onrender.com/".'],
    [{ DISABLE_RATE_LIMITS: "true" }, "DISABLE_RATE_LIMITS must not be true in production."],
  ])("explains a wrong value: %o", (override, problem) => {
    expect(envProblems({ ...PRODUCTION, ...override })).toEqual([problem]);
  });

  it("allows http only for a local production run", () => {
    expect(envProblems({ ...PRODUCTION, APP_URL: "http://localhost:3100" })).toEqual([]);
    expect(envProblems({ ...PRODUCTION, APP_URL: "http://127.0.0.1:3100" })).toEqual([]);
  });

  it("explains only the slash for a local URL ending with /", () => {
    expect(envProblems({ ...PRODUCTION, APP_URL: "http://localhost:3100/" })).toEqual([
      'APP_URL must not end with "/", got "http://localhost:3100/".',
    ]);
  });

  it("refuses a development server on Render (NODE_ENV not production)", () => {
    const local = { DATABASE_URL: "postgres://localhost/db", JWT_SECRET: "short" };
    expect(envProblems({ ...local, RENDER: "true" })).toEqual(["NODE_ENV must be production on Render."]);
    expect(envProblems({ ...PRODUCTION, RENDER: "true" })).toEqual([]);
  });

  it("allows DISABLE_RATE_LIMITS outside production (the e2e server)", () => {
    expect(envProblems({ DATABASE_URL: "postgres://localhost/db", JWT_SECRET: "short", DISABLE_RATE_LIMITS: "true" })).toEqual([]);
  });

  it("only warns about another TZ: the database's times are read in Europe/Sarajevo anyway", () => {
    expect(envProblems({ ...PRODUCTION, TZ: "UTC" })).toEqual([]);
    expect(envWarnings({ ...PRODUCTION, TZ: "UTC" })).toEqual([
      "TZ is UTC, not Europe/Sarajevo. Times stay right (the database's are read in Europe/Sarajevo), but set TZ=Europe/Sarajevo.",
    ]);
    expect(envWarnings(PRODUCTION)).toEqual([]);
  });

  it("validateEnv throws with every problem, one per line", () => {
    expect(() => validateEnv({ ...PRODUCTION, TZ: "", JOBS_TOKEN: "" })).toThrow(
      "Environment not valid:\n- JOBS_TOKEN is required in production (the bearer token of POST /internal/jobs/:name).\n- TZ is required in production (Europe/Sarajevo, the business time zone).",
    );
  });
});
