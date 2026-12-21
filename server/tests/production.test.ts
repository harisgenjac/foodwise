import fs from "fs";
import os from "os";
import path from "path";
import express from "express";
import request from "supertest";
import app from "../src/app.js";
import pool from "../src/config/db.js";
import { countsAsActivity, isActive, markActivity, onWake, resetActivityForTests } from "../src/jobs/activity.js";
import { resetDailyJobsForTests } from "../src/jobs/daily.js";
import { todayInAppTimezone } from "../src/utils/dates.js";
import { serveClient } from "../src/web/clientApp.js";

// The production setup: the health checks, the job trigger, what counts as someone using the site,
// the security headers and the served client. The daily jobs are spies here (their own tests cover
// them), so a triggered run changes no data.
vi.mock("../src/jobs/expireProducts.js", () => ({ expireProducts: vi.fn(async () => 0) }));
vi.mock("../src/jobs/cancelMissedPickups.js", () => ({ cancelMissedPickups: vi.fn(async () => 0) }));
vi.mock("../src/jobs/creditRenewals.js", () => ({ runCreditRenewals: vi.fn(async () => ({ created: 0, expired: 0 })) }));
vi.mock("../src/jobs/cleanupUploads.js", () => ({ removeUnusedProductImages: vi.fn(async () => 0) }));
vi.mock("../src/jobs/reportRequests.js", () => ({
  cleanupReportRequests: vi.fn(async () => ({ expired: 0, failed: 0, orphansRemoved: 0 })),
}));
vi.mock("../src/jobs/notificationReminders.js", () => ({
  sendReminders: vi.fn(async () => ({ expiringSoon: 0, pickupToday: 0 })),
}));

const TOKEN = "a-jobs-token-that-is-long-enough-1234567890";

describe("health checks", () => {
  it("GET /healthz answers without touching the database", async () => {
    const connect = vi.spyOn(pool, "connect");
    const query = vi.spyOn(pool, "query");
    const response = await request(app).get("/healthz");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ message: "OK." });
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(connect).not.toHaveBeenCalled();
    expect(query).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it("GET /readyz checks the database", async () => {
    const response = await request(app).get("/readyz");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ message: "Ready." });
  });

  it("GET /readyz answers 503 when the database is down", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(pool, "query").mockRejectedValueOnce(new Error("down") as never);
    const response = await request(app).get("/readyz");
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: "Database not reachable." });
    expect(consoleError).toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});

describe("activity", () => {
  beforeEach(() => resetActivityForTests());
  afterAll(() => resetActivityForTests());

  it("counts real requests, not the keep-alive, the readiness check, the job trigger or the live stream", () => {
    for (const path of ["/healthz", "/readyz", "/internal/jobs/due", "/api/events"]) expect(countsAsActivity(path)).toBe(false);
    for (const path of ["/", "/login", "/api/notifications", "/api/events-and-more", "/assets/index.js"]) {
      expect(countsAsActivity(path)).toBe(true);
    }
  });

  it("a keep-alive ping leaves the site idle; a page request wakes it once", async () => {
    const woke = vi.fn();
    onWake(woke);
    await request(app).get("/healthz");
    expect(isActive()).toBe(false);
    await request(app).get("/api/config");
    expect(isActive()).toBe(true);
    await request(app).get("/api/config");
    expect(woke).toHaveBeenCalledTimes(1);
  });

  it("goes idle 15 minutes after the last request", () => {
    const start = Date.now();
    markActivity(start);
    expect(isActive(start + 14 * 60_000)).toBe(true);
    expect(isActive(start + 15 * 60_000)).toBe(false);
  });
});

describe("POST /internal/jobs/:name", () => {
  const today = todayInAppTimezone();
  let consoleLog: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    vi.stubEnv("JOBS_TOKEN", TOKEN);
    resetDailyJobsForTests();
    await pool.query("DELETE FROM job_runs WHERE job_runs.run_date = $1", [today]);
    consoleLog = vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    await pool.query("DELETE FROM job_runs WHERE job_runs.run_date = $1", [today]);
  });

  it("is a plain 404 without the right token", async () => {
    for (const authorization of [undefined, "Bearer wrong", `Basic ${TOKEN}`, `Bearer ${TOKEN}x`]) {
      const call = request(app).post("/internal/jobs/expire-products");
      const response = await (authorization ? call.set("Authorization", authorization) : call);
      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: "Route not found." });
    }
  });

  it("is a plain 404 when JOBS_TOKEN is not set", async () => {
    vi.stubEnv("JOBS_TOKEN", "");
    const response = await request(app).post("/internal/jobs/expire-products").set("Authorization", "Bearer ");
    expect(response.status).toBe(404);
  });

  it("runs a due job once a day and logs one line", async () => {
    const call = () => request(app).post("/internal/jobs/expire-products").set("Authorization", `Bearer ${TOKEN}`);
    const first = await call();
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ message: "Job checked.", job: { name: "expire-products", status: "ran" } });
    expect(consoleLog).toHaveBeenCalledWith("[jobs] trigger expire-products: ran");
    expect((await call()).body.job.status).toBe("already-done");
  });

  it("checks every daily job with `due`", async () => {
    vi.stubEnv("DEMO_MODE", "false");
    const response = await request(app).post("/internal/jobs/due").set("Authorization", `Bearer ${TOKEN}`);
    expect(response.status).toBe(200);
    expect(response.body.jobs["expire-products"]).toBe("ran");
    expect(response.body.jobs["demo-reset"]).toBe("disabled");
  });

  it("answers 404 for an unknown job and forces only the demo reset", async () => {
    const auth = `Bearer ${TOKEN}`;
    expect((await request(app).post("/internal/jobs/nope").set("Authorization", auth)).status).toBe(404);
    const forced = await request(app).post("/internal/jobs/expire-products?force=true").set("Authorization", auth);
    expect(forced.status).toBe(400);
    expect(forced.body).toEqual({ error: "Only the demo reset can be forced." });
    vi.stubEnv("DEMO_MODE", "false");
    const demo = await request(app).post("/internal/jobs/demo-reset?force=true").set("Authorization", auth);
    expect(demo.body.job).toEqual({ name: "demo-reset", status: "disabled" });
  });

  it("answers 500 when the job fails, so the workflow fails", async () => {
    const { expireProducts } = await import("../src/jobs/expireProducts.js");
    vi.mocked(expireProducts).mockRejectedValueOnce(new Error("boom"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await request(app).post("/internal/jobs/expire-products").set("Authorization", `Bearer ${TOKEN}`);
    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: "The job failed." });
  });
});

describe("security headers", () => {
  it("sends the CSP with the sources the client uses, and no X-Powered-By", async () => {
    const response = await request(app).get("/healthz");
    const csp = response.headers["content-security-policy"];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("img-src 'self' data: blob: https://flagcdn.com https://tile.openstreetmap.org");
    // Cloudflare Web Analytics: the beacon script and the page views it sends.
    expect(csp).toContain("script-src 'self' https://static.cloudflareinsights.com");
    expect(csp).toContain("connect-src 'self' https://cloudflareinsights.com");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-powered-by"]).toBeUndefined();
    // The client on another port (development, e2e) loads uploaded images from the API's.
    expect(response.headers["cross-origin-resource-policy"]).toBe("same-site");
    // OpenStreetMap blocks tile requests without a Referer; other sites get only the origin.
    expect(response.headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  });

  it("refuses a JSON body over 100 kB", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ email: "a".repeat(110_000) }));
    expect(response.status).toBe(413);
    expect(response.body.error).toBeDefined();
    expect(JSON.stringify(response.body)).not.toMatch(/at .*\.js/);
  });
});

describe("the served client", () => {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), "client-dist-"));
  fs.mkdirSync(path.join(dist, "assets"));
  fs.writeFileSync(path.join(dist, "index.html"), "<!doctype html><title>app</title>");
  fs.writeFileSync(path.join(dist, "assets", "index-abc123.js"), "console.log(1)");
  fs.writeFileSync(path.join(dist, "robots.txt"), "User-agent: *");
  const site = express();
  site.use("/api", (_req, res) => res.status(404).json({ error: "Route not found." }));
  serveClient(site, dist);
  site.use((_req, res) => res.status(404).json({ error: "Route not found." }));

  afterAll(() => fs.rmSync(dist, { recursive: true, force: true }));

  it("caches hashed assets for a year and never index.html", async () => {
    const asset = await request(site).get("/assets/index-abc123.js");
    expect(asset.status).toBe(200);
    expect(asset.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
    const index = await request(site).get("/index.html");
    expect(index.headers["cache-control"]).toBe("no-cache");
    expect((await request(site).get("/robots.txt")).headers["cache-control"]).toBe("public, max-age=3600");
  });

  it("answers every other page with index.html (the client's router and its 404 page)", async () => {
    for (const page of ["/", "/login", "/orders/12", "/no/such/page"]) {
      const response = await request(site).get(page);
      expect(response.status).toBe(200);
      expect(response.text).toContain("<title>app</title>");
      expect(response.headers["cache-control"]).toBe("no-cache");
    }
  });

  it("keeps the API, a missing asset and other methods out of the fallback", async () => {
    expect((await request(site).get("/api/nope")).body).toEqual({ error: "Route not found." });
    expect((await request(site).get("/assets/missing.js")).status).toBe(404);
    expect((await request(site).get("/uploads/logos/x.png")).status).toBe(404);
    expect((await request(site).post("/login")).status).toBe(404);
  });
});
