import request from "supertest";
import app from "../src/app.js";
import { rateLimiters } from "../src/middleware/rateLimit.middleware.js";
import pool from "../src/config/db.js";
import { cleanupUsers, PASSWORD, productPayload, registerAndLogin, userId } from "./helpers.js";

// The real limiters are off under Vitest; this file swaps in enabled ones with low limits.
vi.mock("../src/middleware/rateLimit.middleware.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("../src/middleware/rateLimit.middleware.js")>();
  return {
    ...original,
    rateLimiters: original.createRateLimiters({ api: 30, login: 3, password: 2, upload: 2, forgotPassword: 2, jobs: 2, readiness: 2 }, true, {
      login: 4,
      products: 2,
      orders: 2,
      branches: 2,
      reports: 2,
      donations: 2,
      creditRequests: 2,
      adminCreate: 2,
      upload: 1,
    }),
  };
});

const STORE = "ratelimit-store@test.com";
const RESTAURANT = "ratelimit-restaurant@test.com";
const ADMIN = "ratelimit-admin@test.com";
const TOO_MANY = "Too many requests. Please try again later.";

const loginAs = (email: string, password: string) =>
  request(app).post("/api/auth/login").send({ email, password });

const STORE_2 = "ratelimit-store-2@test.com";
const NEW_USER = "ratelimit-new@test.com";

afterEach(async () => {
  vi.unstubAllEnvs();
  await rateLimiters.reset();
  await cleanupUsers([STORE, STORE_2, RESTAURANT, ADMIN, NEW_USER]);
});

describe("rate limits", () => {
  it("limits /api per IP and answers 429 JSON with the standard headers", async () => {
    for (let i = 0; i < 30; i++) {
      const response = await request(app).get("/api/auth/me");
      expect(response.status).toBe(401);
      expect(response.headers["ratelimit-policy"]).toContain("q=30");
      expect(response.headers["ratelimit"]).toBeDefined();
    }
    const blocked = await request(app).get("/api/auth/me");
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ error: TOO_MANY });
    expect(blocked.headers["retry-after"]).toBeDefined();
  });

  it("counts only failed logins, per IP and email", async () => {
    await registerAndLogin(STORE, "STORE");
    await registerAndLogin(RESTAURANT, "RESTAURANT");

    // Successful logins give their slot back.
    for (let i = 0; i < 5; i++) expect((await loginAs(STORE, PASSWORD)).status).toBe(200);

    for (let i = 0; i < 3; i++) expect((await loginAs(STORE, "wrong-password")).status).toBe(400);
    const blocked = await loginAs(STORE, PASSWORD);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe(TOO_MANY);

    // The email is part of the key (case-insensitively), so another account still logs in.
    expect((await loginAs(STORE.toUpperCase(), PASSWORD)).status).toBe(429);
    expect((await loginAs(RESTAURANT, PASSWORD)).status).toBe(200);
  });

  it("limits password changes per user", async () => {
    const store = await registerAndLogin(STORE, "STORE");
    const restaurant = await registerAndLogin(RESTAURANT, "RESTAURANT");
    const change = { current_password: "wrong-password", new_password: "new-password-1" };

    for (let i = 0; i < 2; i++) {
      expect((await store.put("/api/users/me/password").send(change)).status).not.toBe(429);
    }
    const blocked = await store.put("/api/users/me/password").send(change);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe(TOO_MANY);

    expect((await restaurant.put("/api/users/me/password").send(change)).status).not.toBe(429);
  });

  it("limits the admin's password resets", async () => {
    const admin = await registerAndLogin(ADMIN, "ADMIN");
    await registerAndLogin(STORE, "STORE");
    const url = `/api/admin/users/${await userId(STORE)}/password`;

    for (let i = 0; i < 2; i++) {
      expect((await admin.patch(url).send({ password: "short" })).status).toBe(400);
    }
    const blocked = await admin.patch(url).send({ password: "long-enough-1" });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe(TOO_MANY);
  });

  it("shares one upload limit between logo uploads and CSV imports, per user", async () => {
    const store = await registerAndLogin(STORE, "STORE");
    const restaurant = await registerAndLogin(RESTAURANT, "RESTAURANT");

    expect((await store.post("/api/users/me/logo")).body.error).toBe("No image was uploaded.");
    expect((await store.post("/api/products/import")).body.error).toBe("A CSV file is required.");
    const blocked = await store.post("/api/users/me/logo");
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe(TOO_MANY);

    expect((await restaurant.post("/api/users/me/logo")).status).toBe(400);
  });

  it("limits /readyz per IP, but never /healthz", async () => {
    for (let i = 0; i < 2; i++) expect((await request(app).get("/readyz")).status).toBe(200);
    const blocked = await request(app).get("/readyz");
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ error: TOO_MANY });
    for (let i = 0; i < 5; i++) expect((await request(app).get("/healthz")).status).toBe(200);
  });

  it("limits the job trigger per IP before the token check", async () => {
    for (let i = 0; i < 2; i++) expect((await request(app).post("/internal/jobs/due")).status).toBe(404);
    const blocked = await request(app).post("/internal/jobs/due");
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ error: TOO_MANY });
  });

  it("limits reset link requests per IP with the normal answer and no email", async () => {
    await registerAndLogin(STORE, "STORE");
    await pool.query("DELETE FROM email_queue");
    const answer = { message: "If an account exists for this email, we sent a link to set a new password." };
    // The limit is 2 per IP: other addresses count too.
    for (const email of ["nobody-1@test.com", STORE]) {
      const response = await request(app).post("/api/auth/forgot-password").send({ email });
      expect(response.status).toBe(200);
      expect(response.body).toEqual(answer);
    }
    const limited = await request(app).post("/api/auth/forgot-password").send({ email: STORE });
    expect(limited.status).toBe(200);
    expect(limited.body).toEqual(answer);
    const { rows } = await pool.query("SELECT recipient FROM email_queue WHERE template = 'PASSWORD_RESET'");
    expect(rows).toEqual([{ recipient: STORE }]);
  });
});

describe("demo mode rate limits", () => {
  const demoMode = (on: boolean) => vi.stubEnv("DEMO_MODE", on ? "true" : "false");

  it("are off without demo mode", async () => {
    demoMode(false);
    const store = await registerAndLogin(STORE, "STORE");
    for (let i = 0; i < 4; i++) {
      expect((await store.post("/api/products").send(productPayload())).status).toBe(201);
    }
    for (let i = 0; i < 5; i++) expect((await loginAs(STORE, PASSWORD)).status).toBe(200);
  });

  it("limit creating products per IP and user, so another visitor on the same IP still can", async () => {
    demoMode(true);
    const store = await registerAndLogin(STORE, "STORE");
    const other = await registerAndLogin(STORE_2, "STORE");
    await rateLimiters.reset();
    for (let i = 0; i < 2; i++) {
      expect((await store.post("/api/products").send(productPayload())).status).toBe(201);
    }
    const blocked = await store.post("/api/products").send(productPayload());
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ error: TOO_MANY });
    // A CSV import counts as creating products too.
    expect((await store.post("/api/products/import")).status).toBe(429);
    expect((await other.post("/api/products").send(productPayload())).status).toBe(201);
  });

  it("limit the admin's new accounts", async () => {
    demoMode(true);
    const admin = await registerAndLogin(ADMIN, "ADMIN");
    await rateLimiters.reset();
    const create = () => admin.post("/api/admin/users").send({ role: "STORE", email: "not-an-email", password: "x" });
    for (let i = 0; i < 2; i++) expect((await create()).status).toBe(400);
    expect((await create()).status).toBe(429);
  });

  it("count every login per IP, successful ones too", async () => {
    await registerAndLogin(STORE, "STORE");
    await rateLimiters.reset();
    demoMode(true);
    for (let i = 0; i < 4; i++) expect((await loginAs(STORE, PASSWORD)).status).toBe(200);
    expect((await loginAs(STORE, PASSWORD)).status).toBe(429);
  });

  it("make the upload limit stricter", async () => {
    demoMode(true);
    const store = await registerAndLogin(STORE, "STORE");
    await rateLimiters.reset();
    expect((await store.post("/api/users/me/logo")).status).toBe(400);
    expect((await store.post("/api/users/me/logo")).status).toBe(429);
  });
});
