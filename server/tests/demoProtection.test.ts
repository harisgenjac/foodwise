import request from "supertest";
import app from "../src/app.js";
import pool from "../src/config/db.js";
import { createAuthToken } from "../src/services/authTokens.js";
import { DEMO_ACCOUNTS } from "../src/utils/demo.js";
import { cityId, cleanupCompanies, cleanupUsers, insertCompany, insertUser, login, PASSWORD, userId, type Agent } from "./helpers.js";

// In demo mode the seeded demo accounts keep their logins and access, whoever asks; without demo
// mode every one of these actions works as before. The accounts are inserted with the demo emails
// (the demo seed itself is tested in demo.test.ts).
const CHAIN = "Demo Guard Chain";
const VISITOR_ADMIN = "demoguard-admin@test.com";
const VISITOR_STORE = "demoguard-store@test.com";
const NOT_AVAILABLE = "Not available in the demo version.";
const SEEDED = [
  DEMO_ACCOUNTS.admin,
  DEMO_ACCOUNTS.restaurant,
  DEMO_ACCOUNTS.store,
  DEMO_ACCOUNTS.company,
  DEMO_ACCOUNTS.branchCentar,
];

let companyId: number;

beforeEach(async () => {
  companyId = await insertCompany(CHAIN);
  await insertUser(DEMO_ACCOUNTS.admin, "ADMIN", null);
  await insertUser(DEMO_ACCOUNTS.restaurant, "RESTAURANT");
  await insertUser(DEMO_ACCOUNTS.store, "STORE");
  await insertUser(DEMO_ACCOUNTS.company, "COMPANY", null, null, companyId);
  await insertUser(DEMO_ACCOUNTS.branchCentar, "STORE", "Demo Branch", 1000, companyId);
  await insertUser(VISITOR_ADMIN, "ADMIN", null);
  await insertUser(VISITOR_STORE, "STORE");
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await cleanupUsers([...SEEDED, VISITOR_ADMIN, VISITOR_STORE]);
  await cleanupCompanies([CHAIN]);
});

const demoMode = (on: boolean) => vi.stubEnv("DEMO_MODE", on ? "true" : "false");

const passwordHashOf = async (email: string) =>
  (await pool.query<{ password_hash: string }>("SELECT users.password_hash FROM users WHERE users.email = $1", [email]))
    .rows[0]!.password_hash;

interface GuardedAction {
  name: string;
  // Sends the request; `actor` is logged in as the role the action needs.
  send: () => Promise<request.Response>;
  // The status when demo mode is off.
  okStatus: number;
}

// Each case builds its request after the fixture exists (ids differ per test).
const actions: Array<[string, () => Promise<GuardedAction>]> = [
  [
    "changing a seeded account's own password",
    async () => {
      const restaurant = await login(DEMO_ACCOUNTS.restaurant);
      return {
        name: "own password",
        send: () =>
          restaurant.put("/api/users/me/password").send({ current_password: PASSWORD, new_password: "new-password-1" }),
        okStatus: 200,
      };
    },
  ],
  [
    "asking for a reset link for a seeded email",
    async () => ({
      name: "forgot password",
      send: () => request(app).post("/api/auth/forgot-password").send({ email: DEMO_ACCOUNTS.restaurant.toUpperCase() }),
      okStatus: 200,
    }),
  ],
  [
    "checking a seeded account's reset link",
    async () => {
      const token = await createAuthToken(pool, await userId(DEMO_ACCOUNTS.restaurant), "PASSWORD_RESET");
      return {
        name: "reset check",
        send: () => request(app).post("/api/auth/reset-password/check").send({ token }),
        okStatus: 200,
      };
    },
  ],
  [
    "setting a password with a seeded account's reset link",
    async () => {
      const token = await createAuthToken(pool, await userId(DEMO_ACCOUNTS.restaurant), "PASSWORD_RESET");
      return {
        name: "reset password",
        send: () => request(app).post("/api/auth/reset-password").send({ token, password: "new-password-1" }),
        okStatus: 200,
      };
    },
  ],
  ...adminActions(),
  ...companyActions(),
];

function adminActions(): Array<[string, () => Promise<GuardedAction>]> {
  const asAdmin = async (send: (admin: Agent) => Promise<request.Response>, okStatus = 200) => {
    const admin = await login(VISITOR_ADMIN);
    return { name: "admin", send: () => send(admin), okStatus };
  };
  return [
    [
      "an admin setting a seeded account's password",
      async () => {
        const id = await userId(DEMO_ACCOUNTS.restaurant);
        return asAdmin((admin) => admin.patch(`/api/admin/users/${id}/password`).send({ password: "temporary-1" }));
      },
    ],
    [
      "an admin resending a seeded account's invitation",
      async () => {
        const id = await userId(DEMO_ACCOUNTS.restaurant);
        return asAdmin((admin) => admin.post(`/api/admin/users/${id}/invitation`));
      },
    ],
    [
      "an admin sending a seeded account a reset link",
      async () => {
        const id = await userId(DEMO_ACCOUNTS.restaurant);
        return asAdmin((admin) => admin.post(`/api/admin/users/${id}/password-reset-link`));
      },
    ],
    [
      "an admin blocking a seeded account (the demo admin too)",
      async () => {
        const id = await userId(DEMO_ACCOUNTS.admin);
        return asAdmin((admin) => admin.post(`/api/admin/users/${id}/block`).send({ reason: "Test" }));
      },
    ],
    [
      "an admin blocking the demo chain",
      async () => asAdmin((admin) => admin.post(`/api/admin/companies/${companyId}/block`).send({ reason: "Test" })),
    ],
    [
      "an admin deactivating a seeded branch",
      async () => {
        const id = await userId(DEMO_ACCOUNTS.branchCentar);
        return asAdmin((admin) => admin.post(`/api/admin/companies/${companyId}/branches/${id}/deactivate`));
      },
    ],
    [
      "an admin attaching the seeded independent store to a company",
      async () => {
        const id = await userId(DEMO_ACCOUNTS.store);
        return asAdmin((admin) => admin.post(`/api/admin/companies/${companyId}/branches/attach`).send({ user_id: id }));
      },
    ],
  ];
}

function companyActions(): Array<[string, () => Promise<GuardedAction>]> {
  const asHeadquarters = async (send: (hq: Agent) => Promise<request.Response>, okStatus = 200) => {
    const hq = await login(DEMO_ACCOUNTS.company);
    return { name: "company", send: () => send(hq), okStatus };
  };
  return [
    [
      "the headquarters setting a seeded branch's password",
      async () => {
        const id = await userId(DEMO_ACCOUNTS.branchCentar);
        return asHeadquarters((hq) => hq.patch(`/api/company/branches/${id}/password`).send({ password: "temporary-1" }));
      },
    ],
    [
      "the headquarters resending a seeded branch's invitation",
      async () => {
        const id = await userId(DEMO_ACCOUNTS.branchCentar);
        return asHeadquarters((hq) => hq.post(`/api/company/branches/${id}/invitation`));
      },
    ],
    [
      "the headquarters deactivating a seeded branch",
      async () => {
        const id = await userId(DEMO_ACCOUNTS.branchCentar);
        return asHeadquarters((hq) => hq.post(`/api/company/branches/${id}/deactivate`));
      },
    ],
  ];
}

describe("demo account protection", () => {
  describe.each(actions)("%s", (_name, build) => {
    it("is refused with 403 in demo mode and changes nothing", async () => {
      const action = await build();
      const hashes = await Promise.all(SEEDED.map(passwordHashOf));
      demoMode(true);
      const response = await action.send();
      expect(response.status).toBe(403);
      expect(response.body).toEqual({ error: NOT_AVAILABLE });
      expect(await Promise.all(SEEDED.map(passwordHashOf))).toEqual(hashes);
      const changed = await pool.query(
        `SELECT users.email FROM users
         WHERE users.email = ANY($1) AND (users.is_blocked OR users.deactivated_at IS NOT NULL)`,
        [SEEDED],
      );
      expect(changed.rows).toEqual([]);
      const store = await pool.query<{ company_id: number | null }>(
        "SELECT users.company_id FROM users WHERE users.email = $1",
        [DEMO_ACCOUNTS.store],
      );
      expect(store.rows[0]!.company_id).toBeNull();
    });

    it("works as before without demo mode", async () => {
      const action = await build();
      demoMode(false);
      const response = await action.send();
      expect(response.status).toBe(action.okStatus);
    });
  });

  it("leaves accounts visitors created alone in demo mode", async () => {
    demoMode(true);
    const admin = await login(VISITOR_ADMIN);
    const id = await userId(VISITOR_STORE);
    expect((await admin.patch(`/api/admin/users/${id}/password`).send({ password: "temporary-1" })).status).toBe(200);
    expect((await admin.post(`/api/admin/users/${id}/block`).send({ reason: "Test" })).status).toBe(200);
    expect(
      (await request(app).post("/api/auth/forgot-password").send({ email: VISITOR_ADMIN })).status,
    ).toBe(200);
  });

  it("still lets a seeded account log in, edit its profile and turn email notifications off in demo mode", async () => {
    demoMode(true);
    const restaurant = await login(DEMO_ACCOUNTS.restaurant);
    expect((await restaurant.put("/api/users/me").send({
      first_name: "Demo",
      last_name: "Gost",
      business_name: "Demo Restoran",
      city_id: await cityId("Sarajevo"),
      phone: "061000000",
      address: "Ferhadija 1",
      description: "Opis",
    })).status).toBe(200);
    expect((await restaurant.patch("/api/users/me/email-notifications").send({ enabled: false })).status).toBe(200);
  });
});

describe("new accounts in demo mode", () => {
  const NEW_USER = "demoguard-new@test.com";
  const NEW_COMPANY = "Demo Guard New Company";
  const NEW_HQ = "demoguard-new-hq@test.com";
  const NEW_BRANCH = "demoguard-new-branch@test.com";

  afterEach(async () => {
    await cleanupUsers([NEW_USER, NEW_HQ, NEW_BRANCH]);
    await cleanupCompanies([NEW_COMPANY]);
  });

  it("are refused with an invitation and created with a temporary password", async () => {
    demoMode(true);
    const admin = await login(VISITOR_ADMIN);
    const hq = await login(DEMO_ACCOUNTS.company);
    const invite = [
      () => admin.post("/api/admin/users").send({ role: "STORE", email: NEW_USER }),
      () => admin.post("/api/admin/users").send({ role: "STORE", email: NEW_USER, method: "INVITE" }),
      () => admin.post("/api/admin/companies").send({ name: NEW_COMPANY, email: NEW_HQ }),
      () => hq.post("/api/company/branches").send({ email: NEW_BRANCH, business_name: "Nova", city_id: null }),
    ];
    for (const send of invite) {
      const response = await send();
      expect(response.status).toBe(403);
      expect(response.body).toEqual({ error: NOT_AVAILABLE });
    }
    const created = await pool.query("SELECT users.id FROM users WHERE users.email = ANY($1)", [
      [NEW_USER, NEW_HQ, NEW_BRANCH],
    ]);
    expect(created.rows).toEqual([]);

    expect(
      (await admin.post("/api/admin/users").send({ role: "STORE", email: NEW_USER, password: "temporary-1" })).status,
    ).toBe(201);
    expect(
      (await admin.post("/api/admin/companies").send({ name: NEW_COMPANY, email: NEW_HQ, password: "temporary-1" }))
        .status,
    ).toBe(201);
  });

  it("can still be invited without demo mode", async () => {
    demoMode(false);
    const admin = await login(VISITOR_ADMIN);
    const response = await admin.post("/api/admin/users").send({ role: "STORE", email: NEW_USER });
    expect(response.status).toBe(201);
    expect(response.body.message).toBe("User created and invitation sent.");
  });
});
