import request from "supertest";
import app from "../src/app.js";
import { DEMO_EMAILS } from "../src/utils/demo.js";

const DEMO_PASSWORD = "demo-password-123";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/config", () => {
  it("outside demo mode says only demoMode false, with no account or password", async () => {
    vi.stubEnv("DEMO_MODE", "false");
    vi.stubEnv("DEMO_PASSWORD", DEMO_PASSWORD);
    const response = await request(app).get("/api/config");
    expect(response.status).toBe(200);
    expect(response.body.config).toEqual({ demoMode: false });
    const body = JSON.stringify(response.body);
    expect(body).not.toContain(DEMO_PASSWORD);
    expect(body).not.toContain("@josvrijedi.ba");
  });

  it("without DEMO_MODE at all is the same", async () => {
    vi.stubEnv("DEMO_MODE", "");
    vi.stubEnv("DEMO_PASSWORD", DEMO_PASSWORD);
    const response = await request(app).get("/api/config");
    expect(response.body.config).toEqual({ demoMode: false });
  });

  it("in demo mode lists the four card accounts, the password and the protected emails, without a login", async () => {
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv("DEMO_PASSWORD", DEMO_PASSWORD);
    const response = await request(app).get("/api/config");
    expect(response.status).toBe(200);
    expect(response.body.config.demoMode).toBe(true);
    expect(response.body.config.demo.accounts).toEqual([
      { role: "RESTAURANT", email: "demo.restoran@josvrijedi.ba" },
      { role: "STORE", email: "demo.trgovina@josvrijedi.ba" },
      { role: "COMPANY", email: "demo.firma@josvrijedi.ba" },
      { role: "ADMIN", email: "demo.admin@josvrijedi.ba" },
    ]);
    expect(response.body.config.demo.password).toBe(DEMO_PASSWORD);
    expect(response.body.config.demo.protectedEmails).toEqual(DEMO_EMAILS);
    expect(response.body.config.demo.protectedEmails).toHaveLength(14);
  });
});
