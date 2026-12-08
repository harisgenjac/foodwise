// The demo: a small, realistic platform in Bosnian for presentations and the public demo site
// (DEMO_MODE). Written by `npm run seed:demo` (seedDemo.ts) and by the nightly demo reset
// (jobs/demoReset.ts). Every time is relative to the moment it runs (business days and hours in
// APP_TIMEZONE), so the demo always looks current.
//
// The accounts (all with the password in DEMO_PASSWORD):
// - demo.restoran@josvrijedi.ba  restaurant Restoran Ukus (Sarajevo)
// - demo.trgovina@josvrijedi.ba  independent store Bašta Fresh (Sarajevo)
// - demo.firma@josvrijedi.ba     headquarters of the chain Zrno Market, with the branch logins
//                                filijala.visoko@, filijala.kakanj@ and filijala.zenica@
// - demo.admin@josvrijedi.ba     platform administrator
// - demo.bistro@josvrijedi.ba    a second restaurant (Bistro Lipa, Visoko), so the stores have more
//                                than one customer
// - six more stores with a complete profile only (no products, orders or credits), so the
//   marketplace has ten: pekara.kora@, mesnica.hrast@, mlijecni.kutak@, vocarna.suncica@,
//   ribarnica.plavo@ and slasticarna.medena@
//
// Every image is a file of the client's build (client/public/demo/, sources in its CREDITS.md):
// the businesses' logos (a branch shows its company's) and one photo per product.
//
// The data follows the app's rules: every product is charged its credit through creditService at
// the time it was posted (so the plans and the usage add up), orders carry the history rows,
// notifications and timestamps their status implies, and a delivery order has the mock provider's
// delivery and events. Brands, people and addresses are fictional.
import type { PoolClient } from "pg";
import { chargeForProduct, grantTopup } from "../services/creditService.js";
import { createCreditRequest } from "../services/creditRequests.js";
import { runReportRequest } from "../services/reportRequests.js";
import { MISSED_PICKUP_REASON } from "../services/orders/actions.js";
import { ORDER_CODE_ALPHABET, ORDER_CODE_LENGTH } from "../services/orders/codes.js";
import { DEMO_ACCOUNTS, DEMO_EMAILS } from "../utils/demo.js";
import { creditMonth } from "../utils/creditTime.js";
import { APP_TIMEZONE, todayInAppTimezone } from "../utils/dates.js";
import { demoProductImage, type DemoProductImage } from "../utils/productImages.js";
import { everyDay, grantMonthlyPlan, insertAdmin, insertBusiness, insertCompany, cityLookup } from "./seedAccounts.js";

// The accounts, the password and the demo mode switch live in utils/demo.ts.

const demoLogo = (name: string) => `/demo/logos/${name}.svg`;
export { DEMO_ACCOUNTS, demoPasswordFromEnv } from "../utils/demo.js";

// ---------- Time (business days and wall-clock hours in APP_TIMEZONE) ----------

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const offsetFormat = new Intl.DateTimeFormat("en-US", { timeZone: APP_TIMEZONE, timeZoneName: "longOffset" });
const wallFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: APP_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const offsetMinutes = (instant: Date) => {
  const name = offsetFormat.formatToParts(instant).find((part) => part.type === "timeZoneName")?.value ?? "";
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(name);
  if (!match) return 0;
  return (match[1] === "-" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3]));
};

// The instant of a local wall-clock time; `hours` may be fractional (14.5 = 14:30).
const at = (day: string, hours: number): Date => {
  const wall = Date.parse(`${day}T00:00:00Z`) + Math.round(hours * 60) * MINUTE_MS;
  const guess = wall - offsetMinutes(new Date(wall)) * MINUTE_MS;
  return new Date(wall - offsetMinutes(new Date(guess)) * MINUTE_MS);
};
const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const addMinutes = (instant: Date, minutes: number) => new Date(instant.getTime() + minutes * MINUTE_MS);
// The local wall-clock time of an instant, for the `timestamp without time zone` columns (the app
// writes them in the session's time zone, APP_TIMEZONE: created_at, pickup_at, ...).
const wall = (instant: Date) => wallFormat.format(instant);
const localHour = (instant: Date) => {
  const time = wall(instant).slice(11, 16).split(":").map(Number);
  return (time[0] ?? 0) + (time[1] ?? 0) / 60;
};

// ---------- Removing an earlier demo ----------

// Deletes the demo accounts and everything tied to them (their orders, products, credits,
// notifications, reports, the admin's announcements and log, the chain with all its branches), so
// the demo can be written again. Other accounts stay. Runs inside the caller's transaction; the
// credit ledger is append-only, so its maintenance switch is turned on for this transaction only.
export const removeDemoData = async (client: PoolClient) => {
  const companies = await client.query<{ company_id: number }>(
    "SELECT DISTINCT users.company_id FROM users WHERE users.email = ANY($1) AND users.company_id IS NOT NULL",
    [DEMO_EMAILS],
  );
  const companyIds = companies.rows.map((row) => row.company_id);
  const users = await client.query<{ id: number }>(
    "SELECT users.id FROM users WHERE users.email = ANY($1) OR users.company_id = ANY($2)",
    [DEMO_EMAILS, companyIds],
  );
  const ids = users.rows.map((row) => row.id);
  if (ids.length === 0 && companyIds.length === 0) return;

  await client.query("SET LOCAL app.ledger_maintenance = 'on'");
  await client.query("DELETE FROM orders WHERE orders.store_id = ANY($1) OR orders.restaurant_id = ANY($1)", [ids]);
  // Refunds first: they reference the charges they refund.
  await client.query(
    `DELETE FROM credit_transactions
     WHERE credit_transactions.refunds_transaction_id IS NOT NULL
       AND (credit_transactions.user_id = ANY($1) OR credit_transactions.created_by_user_id = ANY($1))`,
    [ids],
  );
  await client.query(
    "DELETE FROM credit_transactions WHERE credit_transactions.user_id = ANY($1) OR credit_transactions.created_by_user_id = ANY($1)",
    [ids],
  );
  await client.query("DELETE FROM admin_actions WHERE admin_actions.admin_id = ANY($1)", [ids]);
  await client.query("DELETE FROM announcements WHERE announcements.admin_id = ANY($1)", [ids]);
  await client.query("DELETE FROM users WHERE users.id = ANY($1)", [ids]);
  await client.query("DELETE FROM companies WHERE companies.id = ANY($1)", [companyIds]);
};

// ---------- The demo ----------

export interface DemoCounts {
  users: number;
  products: number;
  orders: number;
  creditRequests: number;
  creditTransactions: number;
  notifications: number;
  reportRequests: number;
}

export interface DemoResult {
  counts: DemoCounts;
  // QUEUED report requests to generate once the transaction is committed (generateDemoReports).
  queuedReportIds: number[];
}

type Source = "RESTAURANT" | "STORE" | "ADMIN" | "SYSTEM" | "PROVIDER";
type ItemStatus = "Pending" | "Confirmed" | "InDelivery" | "Completed" | "Rejected" | "Cancelled";
type ChangeReason = "NOT_ENOUGH_STOCK" | "QUALITY" | "OTHER";

interface Product {
  id: number;
  storeId: number;
  name: string;
  price: number;
}

interface Line {
  product: Product;
  ordered: number;
  // Accepted quantity when less than ordered.
  quantity?: number;
  status: ItemStatus;
  reason?: ChangeReason;
}

interface HistoryEvent {
  at: Date;
  to: string;
  source: Source;
  actorId?: number | null;
  reason?: string | null;
  // Item rows, when the order's items moved differently (indexes into the lines).
  items?: { index: number; from: string; to: string }[];
}

interface NewOrder {
  storeId: number;
  restaurantId: number;
  lines: Line[];
  status: "Pending" | "Confirmed" | "InDelivery" | "Completed" | "Rejected" | "Cancelled";
  createdAt: Date;
  // A pickup's time; for a delivery the courier's (estimated) pickup at the store.
  pickupAt: Date;
  decidedAt?: Date;
  pickedUpAt?: Date;
  preparedAt?: Date;
  updatedAt: Date;
  events: HistoryEvent[];
  delivery?: { address: string; latitude: number; longitude: number; feeEstimate: number; estimatedAt: Date; readyAt: Date };
}

interface Courier {
  id: string;
  name: string;
  phone: string;
  vehicle: "BICYCLE" | "SCOOTER" | "CAR";
}

const COURIERS: Courier[] = [
  { id: "mock_courier_demo1", name: "Adnan Begić", phone: "+38761223344", vehicle: "SCOOTER" },
  { id: "mock_courier_demo2", name: "Lejla Mujić", phone: "+38762556677", vehicle: "CAR" },
  { id: "mock_courier_demo3", name: "Kenan Hadžić", phone: "+38760889900", vehicle: "BICYCLE" },
];
const DELIVERY_PRICE = 4.5;

// Order codes: the app's alphabet and length, drawn from a fixed sequence so every run writes the
// same codes (unique per store).
const codeDrawer = () => {
  let state = 20261205;
  const next = () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
  const used = new Map<number, Set<string>>();
  return (storeId: number) => {
    const taken = used.get(storeId) ?? new Set<string>();
    used.set(storeId, taken);
    for (;;) {
      const code = Array.from({ length: ORDER_CODE_LENGTH }, () => ORDER_CODE_ALPHABET[Math.floor(next() * ORDER_CODE_ALPHABET.length)]).join("");
      if (!taken.has(code)) {
        taken.add(code);
        return code;
      }
    }
  };
};

// Writes the demo into the caller's transaction (removing an earlier demo first). The READY reports
// are only queued here: their job reads the committed data, so the caller runs generateDemoReports
// after COMMIT.
export const createDemoData = async (client: PoolClient, passwordHash: string, now = new Date()): Promise<DemoResult> => {
  await removeDemoData(client);

  const today = todayInAppTimezone(now);
  const day = (offset: number) => addDays(today, offset);
  const tomorrow = day(1);
  // The "live" orders (pending, in delivery) happen around now during the day; at night (the reset
  // runs at 03:00) they are placed on the last evening instead, so they never sit in the small hours.
  const hour = localHour(now);
  const liveBase = hour >= 9 && hour < 22 ? now : at(hour >= 22 ? today : day(-1), 21.5);
  const ago = (minutes: number) => addMinutes(liveBase, -minutes);
  // Today at `hours` when that is still an hour away, otherwise tomorrow.
  const upcoming = (hours: number) => (at(today, hours).getTime() - now.getTime() > HOUR_MS ? at(today, hours) : at(tomorrow, hours));
  // Points in the current credit month, between its start and now (plans, top-ups).
  // The credit month starts at 00:00 in APP_TIMEZONE; an hour later is safely inside it.
  const monthBegin = at(creditMonth(now), 1).getTime();
  const inMonth = (fraction: number) => new Date(monthBegin + Math.max(0, now.getTime() - monthBegin) * fraction);
  const previousMonthDay = addDays(creditMonth(now), -1);
  const previousMonthAt = at(`${previousMonthDay.slice(0, 7)}-01`, 9);

  const counts: DemoCounts = {
    users: 0, products: 0, orders: 0, creditRequests: 0, creditTransactions: 0, notifications: 0, reportRequests: 0,
  };
  const drawCode = codeDrawer();

  const notify = async (
    userId: number,
    type: string,
    message: string,
    createdAt: Date,
    links: { orderId?: number; productId?: number; creditRequestId?: number; branchId?: number; details?: string } = {},
  ) => {
    // Older than a day: read; newer: unread.
    const isRead = now.getTime() - createdAt.getTime() > DAY_MS;
    await client.query(
      `INSERT INTO notifications (user_id, type, message, order_id, product_id, credit_request_id, branch_id, details,
                                  is_read, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        userId, type, message, links.orderId ?? null, links.productId ?? null, links.creditRequestId ?? null,
        links.branchId ?? null, links.details ?? null, isRead, wall(createdAt),
      ],
    );
    counts.notifications++;
  };

  const logAction = async (
    adminId: number,
    action: string,
    createdAt: Date,
    targets: { userId?: number; creditRequestId?: number; announcementId?: number; orderId?: number; reason?: string } = {},
  ) => {
    await client.query(
      `INSERT INTO admin_actions (admin_id, action, target_user_id, target_credit_request_id, target_announcement_id,
                                  target_order_id, reason, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        adminId, action, targets.userId ?? null, targets.creditRequestId ?? null, targets.announcementId ?? null,
        targets.orderId ?? null, targets.reason ?? null, wall(createdAt),
      ],
    );
  };

  // ----- Accounts -----
  const city = await cityLookup(client);
  const createdAt = at(day(-75), 10);
  const adminId = await insertAdmin(client, {
    firstName: "Amra", lastName: "Hodžić", email: DEMO_ACCOUNTS.admin, passwordHash, createdAt,
  });
  const storeHours = everyDay("07:00", "21:00");
  const pickupHours = everyDay("08:00", "20:00");
  const restaurantHours = everyDay("10:00", "23:00");

  const ukus = { address: "Ferhadija 12", city: "Sarajevo", latitude: 43.8592, longitude: 18.4247 };
  const restaurantId = await insertBusiness(client, {
    role: "RESTAURANT", email: DEMO_ACCOUNTS.restaurant, firstName: "Emir", lastName: "Softić",
    businessName: "Restoran Ukus", cityId: city(ukus.city), address: ukus.address, phone: "+38761234567",
    passwordHash, openingSchedule: restaurantHours, logoUrl: demoLogo("restoran-ukus"),
    description: "Tradicionalna bosanska kuhinja u srcu Baščaršije. Svaki dan kuhamo svježa jela od lokalnih namirnica.",
    location: ukus, createdAt,
  });
  const lipa = { address: "Čaršijska 14", city: "Visoko", latitude: 43.989, longitude: 18.1785 };
  const bistroId = await insertBusiness(client, {
    role: "RESTAURANT", email: DEMO_ACCOUNTS.bistro, firstName: "Maja", lastName: "Jurić",
    businessName: "Bistro Lipa", cityId: city(lipa.city), address: lipa.address, phone: "+38762345678",
    passwordHash, openingSchedule: everyDay("08:00", "22:00"), logoUrl: demoLogo("bistro-lipa"),
    description: "Mali bistro sa dnevnim menijem, domaćim pecivom i kafom.", location: lipa, createdAt,
  });
  const storeId = await insertBusiness(client, {
    role: "STORE", email: DEMO_ACCOUNTS.store, firstName: "Haris", lastName: "Delić",
    businessName: "Bašta Fresh", cityId: city("Sarajevo"), address: "Zmaja od Bosne 40", phone: "+38733456789",
    passwordHash, openingSchedule: storeHours, pickupSchedule: pickupHours, logoUrl: demoLogo("basta-fresh"),
    description: "Komšijski market sa svježim voćem, povrćem, mesom i pekarskim proizvodima.",
    location: { latitude: 43.8546, longitude: 18.3958 }, deliveryEnabled: true, preparationMinutes: 30, createdAt,
  });
  const { companyId, hqId } = await insertCompany(client, {
    name: "Zrno Market",
    description: "Lanac marketa u Visokom, Kaknju i Zenici.",
    logoUrl: demoLogo("zrno-market"),
    hq: { firstName: "Selma", lastName: "Kovač", email: DEMO_ACCOUNTS.company, phone: "+38733567890" },
    passwordHash, createdAt,
  });
  // The branches have no logo of their own: the app shows the company's.
  const branch = (email: string, cityName: string, address: string, latitude: number, longitude: number, delivers = false) =>
    insertBusiness(client, {
      role: "STORE", email, firstName: "Poslovnica", lastName: cityName, businessName: `Zrno Market ${cityName}`,
      cityId: city(cityName), address, phone: "+38733567800", passwordHash, openingSchedule: storeHours,
      pickupSchedule: pickupHours, companyId, location: { latitude, longitude }, createdAt,
      ...(delivers && { deliveryEnabled: true, preparationMinutes: 30 }),
    });
  // Deliveries stay within a city: Bašta Fresh delivers to Restoran Ukus (Sarajevo), Zrno Market
  // Visoko to Bistro Lipa (Visoko).
  const zrnoVisokoId = await branch(DEMO_ACCOUNTS.branchVisoko, "Visoko", "Alije Izetbegovića 5", 43.9886, 18.1779, true);
  const zrnoKakanjId = await branch(DEMO_ACCOUNTS.branchKakanj, "Kakanj", "Alije Izetbegovića 22", 44.1297, 18.12);
  const zrnoZenicaId = await branch(DEMO_ACCOUNTS.branchZenica, "Zenica", "Maršala Tita 50", 44.2034, 17.9077);
  // Stores with a complete profile only: no products, orders or credits.
  const profileOnlyStores = [
    {
      email: DEMO_ACCOUNTS.pekaraKora, name: "Pekara Kora", logo: "pekara-kora", city: "Sarajevo", address: "Titova 20",
      latitude: 43.8587, longitude: 18.418, hours: everyDay("06:00", "20:00"), first: "Adis", last: "Mehić",
      description: "Porodična pekara: hljeb, peciva i burek iz krušne peći, svaki dan od šest ujutro.",
    },
    {
      email: DEMO_ACCOUNTS.mesnicaHrast, name: "Mesnica Hrast", logo: "mesnica-hrast", city: "Tuzla", address: "Turalibegova 15",
      latitude: 44.5384, longitude: 18.6763, hours: everyDay("07:00", "19:00"), first: "Samir", last: "Hasić",
      description: "Svježe meso od domaćih uzgajivača, sušeno meso i roštilj program.",
    },
    {
      email: DEMO_ACCOUNTS.mlijecniKutak, name: "Mliječni kutak", logo: "mlijecni-kutak", city: "Tuzla", address: "Maršala Tita 34",
      latitude: 44.537, longitude: 18.67, hours: everyDay("07:00", "20:00"), first: "Lejla", last: "Omerović",
      description: "Domaći mliječni proizvodi: sir, kajmak, jogurt i mlijeko sa okolnih farmi.",
    },
    {
      email: DEMO_ACCOUNTS.vocarnaSuncica, name: "Voćarna Sunčica", logo: "vocarna-suncica", city: "Visoko", address: "Mule Hodžića 8",
      latitude: 43.988, longitude: 18.177, hours: everyDay("07:00", "20:00"), first: "Amela", last: "Begović",
      description: "Sezonsko voće i povrće iz Visokog i okoline.",
    },
    {
      email: DEMO_ACCOUNTS.ribarnicaPlavo, name: "Ribarnica Plavo", logo: "ribarnica-plavo", city: "Ilidža", address: "Butmirska cesta 15",
      latitude: 43.8285, longitude: 18.3105, hours: everyDay("08:00", "18:00"), first: "Damir", last: "Kurtović",
      description: "Svježa riba i morski plodovi, pastrmka iz domaćih ribnjaka.",
    },
    {
      email: DEMO_ACCOUNTS.slasticarnaMedena, name: "Slastičarna Medena", logo: "slasticarna-medena", city: "Zenica", address: "Masarykova 12",
      latitude: 44.201, longitude: 17.906, hours: everyDay("09:00", "22:00"), first: "Nermina", last: "Zukić",
      description: "Torte, kolači i sladoled po domaćim receptima.",
    },
  ];
  for (const store of profileOnlyStores) {
    await insertBusiness(client, {
      role: "STORE", email: store.email, firstName: store.first, lastName: store.last, businessName: store.name,
      cityId: city(store.city), address: store.address, phone: "+38733600000", passwordHash, openingSchedule: store.hours,
      pickupSchedule: store.hours, description: store.description, logoUrl: demoLogo(store.logo),
      location: { latitude: store.latitude, longitude: store.longitude }, createdAt,
    });
  }
  // Demo accounts send no emails (visitors use made-up addresses).
  await client.query("UPDATE users SET email_notifications = false WHERE users.email = ANY($1)", [DEMO_EMAILS]);
  counts.users = DEMO_EMAILS.length;

  // ----- Credit plans: last month and this month, approved by the admin -----
  const plans: { userId: number; plan: "Basic" | "Standard"; hq: boolean; previous: boolean }[] = [
    { userId: storeId, plan: "Standard", hq: false, previous: true },
    { userId: zrnoVisokoId, plan: "Standard", hq: true, previous: true },
    { userId: zrnoKakanjId, plan: "Basic", hq: true, previous: true },
    { userId: zrnoZenicaId, plan: "Basic", hq: true, previous: true },
  ];
  for (const { userId, plan, hq, previous } of plans) {
    const requestedBy = hq ? { userId: hqId, source: "COMPANY" as const } : { userId, source: "USER" as const };
    if (previous) {
      await grantMonthlyPlan(client, { userId, planName: plan, autoRenew: true, adminId, at: previousMonthAt, requestedBy });
    }
    const approvedAt = inMonth(0.02);
    const { requestId } = await grantMonthlyPlan(client, { userId, planName: plan, autoRenew: true, adminId, at: approvedAt, requestedBy });
    await logAction(adminId, "APPROVE_CREDIT_REQUEST", approvedAt, { userId, creditRequestId: requestId });
    if (hq) {
      await notify(hqId, "BRANCH_CREDIT_REQUEST_APPROVED", "A branch subscription request was approved.", approvedAt, {
        creditRequestId: requestId, branchId: userId,
      });
    } else {
      await notify(userId, "CREDIT_REQUEST_APPROVED", "Your subscription request was approved.", approvedAt, { creditRequestId: requestId });
    }
  }

  // An approved top-up of the store earlier this month.
  const packages = await client.query<{ id: number; credits: number }>("SELECT topup_packages.id, topup_packages.credits FROM topup_packages");
  const packageId = (credits: number) => {
    const found = packages.rows.find((row) => row.credits === credits);
    if (!found) throw new Error(`Top-up package of ${credits} credits is missing; run the base seed first.`);
    return found.id;
  };
  {
    const askedAt = inMonth(0.45);
    const approvedAt = inMonth(0.5);
    const requestId = await createCreditRequest(client, { request_type: "TOPUP", topup_package_id: packageId(10) }, {
      userId: storeId, requestedBy: storeId, source: "USER",
    }, askedAt);
    await grantTopup(client, { userId: storeId, packageId: packageId(10), requestId, by: { actor: "ADMIN", userId: adminId } }, approvedAt);
    await client.query(
      `UPDATE credit_requests SET status = 'APPROVED', reviewed_by = $2, reviewed_at = $3, created_at = $4
       WHERE credit_requests.id = $1`,
      [requestId, adminId, approvedAt, askedAt],
    );
    await notify(adminId, "CREDIT_REQUEST_CREATED", "New top-up request waiting for approval.", askedAt, { creditRequestId: requestId });
    await logAction(adminId, "APPROVE_CREDIT_REQUEST", approvedAt, { userId: storeId, creditRequestId: requestId });
    await notify(storeId, "CREDIT_REQUEST_APPROVED", "Your top-up request was approved.", approvedAt, { creditRequestId: requestId });
  }

  // ----- Products (each charged 1 credit when posted) -----
  const products: Record<string, Product> = {};
  const post = async (
    key: string,
    storeOwner: number,
    p: {
      name: string; description: string; category: string; unit: string; original: number; price: number; quantity: number;
      expiry: string; postedAt: Date; status?: "Available" | "Sold" | "Expired"; updatedAt?: Date; image: DemoProductImage;
    },
  ) => {
    const inserted = await client.query<{ id: number }>(
      `INSERT INTO products (store_id, name, description, category, original_price, discounted_price, quantity, unit,
                             expiry_date, status, image_url, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
      [
        storeOwner, p.name, p.description, p.category, p.original, p.price, p.quantity, p.unit, p.expiry,
        p.status ?? "Available", demoProductImage(p.image), wall(p.postedAt), wall(p.updatedAt ?? p.postedAt),
      ],
    );
    const id = inserted.rows[0]!.id;
    await chargeForProduct(client, storeOwner, { id, category: p.category }, p.postedAt);
    products[key] = { id, storeId: storeOwner, name: p.name, price: p.price };
    counts.products++;
    return products[key]!;
  };

  // Bašta Fresh: on offer (two expire today, one tomorrow).
  await post("chicken", storeId, {
    name: "Pileći file", description: "Svježi pileći file, vakumirano pakovanje.", category: "Meat", unit: "kg",
    original: 14.9, price: 9.9, quantity: 12, expiry: day(2), postedAt: at(day(-1), 8.5), image: "pileci-file",
  });
  await post("milk", storeId, {
    name: "Mlijeko 2,8% 1 l", description: "Trajno mlijeko, rok uskoro ističe.", category: "Dairy", unit: "kom",
    original: 2.2, price: 1.4, quantity: 40, expiry: day(3), postedAt: at(day(-1), 8.6), image: "mlijeko",
  });
  await post("yogurt", storeId, {
    name: "Jogurt 1 kg", description: "Tekući jogurt 2,8% mm.", category: "Dairy", unit: "kom",
    original: 3.1, price: 1.9, quantity: 25, expiry: today, postedAt: at(day(-1), 8.7), image: "jogurt",
  });
  await post("bread", storeId, {
    name: "Bijeli hljeb", description: "Hljeb iz jutarnje ture, pečen u našoj pekari.", category: "Bakery", unit: "kom",
    original: 1.5, price: 0.7, quantity: 30, expiry: today, postedAt: at(day(-1), 7.5), image: "hljeb-bijeli",
  });
  await post("bananas", storeId, {
    name: "Banane", description: "Zrele banane, idealne za kolače i smoothie.", category: "Fruits", unit: "kg",
    original: 3.2, price: 1.8, quantity: 18, expiry: day(2), postedAt: at(day(-1), 8), image: "banane",
  });
  await post("tomatoes", storeId, {
    name: "Paradajz", description: "Domaći paradajz, za salate i umake.", category: "Vegetables", unit: "kg",
    original: 3.5, price: 1.9, quantity: 15, expiry: tomorrow, postedAt: at(day(-1), 8.2), image: "paradajz",
  });
  await post("juice", storeId, {
    name: "Sok od narandže 1 l", description: "100% sok od narandže, bez dodanog šećera.", category: "Drinks", unit: "kom",
    original: 3.2, price: 1.8, quantity: 24, expiry: day(10), postedAt: at(day(-2), 10), image: "sok-od-narandze",
  });
  await post("vegetableMix", storeId, {
    name: "Smrznuto povrće 1 kg", description: "Mješavina graška, mrkve i kukuruza, duboko smrznuta.", category: "Frozen Food",
    unit: "pak", original: 4.5, price: 2.7, quantity: 10, expiry: day(20), postedAt: at(day(-5), 11), image: "smrznuto-povrce",
  });
  // Sold out by two orders (below).
  await post("croissants", storeId, {
    name: "Kroasani sa maslacem", description: "Kroasani od jučer, i dalje mekani.", category: "Bakery", unit: "kom",
    original: 1.2, price: 0.6, quantity: 12, expiry: tomorrow, postedAt: at(day(-3), 8), status: "Sold",
    updatedAt: at(day(-1), 10.2), image: "kroasani",
  });
  // Expired: the midnight job took them off the marketplace after their expiry day.
  const expired: {
    key: string; name: string; category: string; unit: string; original: number; price: number; quantity: number;
    expiryOffset: number; posted: number; image: DemoProductImage;
  }[] = [
    { key: "trapist", name: "Sir trapist", category: "Dairy", unit: "kg", original: 15, price: 8.9, quantity: 3, expiryOffset: -1, posted: -6, image: "sir-trapist" },
    { key: "sourCream", name: "Pavlaka 20% 400 g", category: "Dairy", unit: "kom", original: 2.6, price: 1.5, quantity: 6, expiryOffset: -2, posted: -7, image: "pavlaka" },
    { key: "onions", name: "Crveni luk", category: "Vegetables", unit: "kg", original: 1.8, price: 0.9, quantity: 15, expiryOffset: -3, posted: -5, image: "luk-crveni" },
  ];
  for (const e of expired) {
    const expiredAt = at(day(e.expiryOffset + 1), 0);
    const product = await post(e.key, storeId, {
      name: e.name, description: "Rok trajanja je istekao.", category: e.category, unit: e.unit, original: e.original,
      price: e.price, quantity: e.quantity, expiry: day(e.expiryOffset), postedAt: at(day(e.posted), 9), status: "Expired",
      updatedAt: expiredAt, image: e.image,
    });
    await notify(storeId, "PRODUCT_EXPIRED", `${e.name} has expired and was removed from the marketplace.`, expiredAt, {
      productId: product.id,
    });
  }
  // From earlier this month, sold out and picked up.
  await post("oranges", storeId, {
    name: "Narandže", description: "Slatke narandže za cijeđenje.", category: "Fruits", unit: "kg", original: 3, price: 1.6,
    quantity: 8, expiry: day(-11), postedAt: at(day(-14), 9), status: "Sold", updatedAt: at(day(-14), 12.5), image: "narandze",
  });

  // Zrno Market Visoko.
  await post("salmon", zrnoVisokoId, {
    name: "Losos file", description: "Svježi file lososa, očišćen, bez kostiju.", category: "Fish", unit: "kg",
    original: 42, price: 27.9, quantity: 6, expiry: tomorrow, postedAt: at(day(-1), 9), image: "losos-file",
  });
  await post("mince", zrnoVisokoId, {
    name: "Mljeveno meso", description: "Svježe mljeveno miješano meso, junetina i teletina.", category: "Meat", unit: "kg",
    original: 15.9, price: 10.5, quantity: 10, expiry: day(2), postedAt: at(day(-1), 9.2), image: "mljeveno-meso",
  });
  await post("honey", zrnoVisokoId, {
    name: "Med livadski 900 g", description: "Domaći livadski med, staklenke sa oštećenom etiketom.", category: "Other", unit: "kom",
    original: 22, price: 15, quantity: 5, expiry: day(4), postedAt: at(day(-4), 9), image: "med-livadski",
  });
  // Zrno Market Zenica.
  await post("potatoes", zrnoZenicaId, {
    name: "Krompir", description: "Mladi krompir, vreće po 5 kg.", category: "Vegetables", unit: "kg",
    original: 1.6, price: 0.9, quantity: 50, expiry: day(6), postedAt: at(day(-4), 9.5), image: "krompir",
  });
  await post("apples", zrnoZenicaId, {
    name: "Jabuke Idared", description: "Jabuke sa manjim oštećenjima kore.", category: "Fruits", unit: "kg",
    original: 2.4, price: 1.3, quantity: 40, expiry: day(5), postedAt: at(day(-4), 9.6), image: "jabuke",
  });
  // Zrno Market Visoko again.
  await post("shrimp", zrnoVisokoId, {
    name: "Smrznuti škampi 500 g", description: "Očišćeni škampi, duboko smrznuti.", category: "Frozen Food", unit: "pak",
    original: 14, price: 8.9, quantity: 15, expiry: day(30), postedAt: at(day(-2), 10), image: "smrznuti-skampi",
  });
  await post("water", zrnoVisokoId, {
    name: "Mineralna voda 1,5 l", description: "Gazirana mineralna voda, paket sa oštećenom folijom.", category: "Drinks",
    unit: "kom", original: 1.5, price: 0.8, quantity: 12, expiry: day(-6), postedAt: at(day(-9), 9), status: "Sold",
    updatedAt: at(day(-8), 9.7), image: "mineralna-voda",
  });
  // Zrno Market Kakanj.
  await post("cake", zrnoKakanjId, {
    name: "Čokoladni kolač", description: "Kolač sa tamnom čokoladom, komad.", category: "Bakery", unit: "kom",
    original: 2.5, price: 1.2, quantity: 20, expiry: today, postedAt: at(day(-1), 7), image: "cokoladni-kolac",
  });
  await post("kifle", zrnoKakanjId, {
    name: "Kifle", description: "Domaće kifle.", category: "Bakery", unit: "kom", original: 0.5, price: 0.25,
    quantity: 40, expiry: day(-5), postedAt: at(day(-6), 7), status: "Sold", updatedAt: at(day(-6), 8.3), image: "kifle",
  });

  // ----- Orders -----
  const insertOrder = async (o: NewOrder) => {
    const code = drawCode(o.storeId);
    const order = await client.query<{ id: number }>(
      `INSERT INTO orders
         (store_id, restaurant_id, code, status, fulfilment_method, pickup_at, accept_partial, decided_at, picked_up_at,
          prepared_at, prepared_by, created_at, updated_at, delivery_address, delivery_latitude, delivery_longitude,
          delivery_fee_estimate, delivery_estimated_at, ready_at, delivery_mode)
       VALUES ($1, $2, $3, $4, $5, $6, true, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19) RETURNING id`,
      [
        o.storeId, o.restaurantId, code, o.status, o.delivery ? "DELIVERY" : "PICKUP", wall(o.pickupAt),
        o.decidedAt ?? null, o.pickedUpAt ?? null, o.preparedAt ?? null, o.preparedAt ? o.storeId : null,
        wall(o.createdAt), wall(o.updatedAt), o.delivery?.address ?? null, o.delivery?.latitude ?? null,
        o.delivery?.longitude ?? null, o.delivery?.feeEstimate ?? null, o.delivery?.estimatedAt ?? null,
        o.delivery?.readyAt ?? null, o.delivery ? "STANDARD" : null,
      ],
    );
    const id = order.rows[0]!.id;
    const itemIds: number[] = [];
    for (const line of o.lines) {
      const item = await client.query<{ id: number }>(
        `INSERT INTO order_items (order_id, product_id, restaurant_id, quantity, ordered_quantity, unit_price, status,
                                  picked_up_at, decided_at, change_reason, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
        [
          id, line.product.id, o.restaurantId, line.quantity ?? line.ordered, line.ordered, line.product.price, line.status,
          line.status === "Completed" || line.status === "InDelivery" ? (o.pickedUpAt ?? null) : null,
          line.status === "Pending" ? null : (o.decidedAt ?? null), line.reason ?? null, wall(o.createdAt), wall(o.updatedAt),
        ],
      );
      itemIds.push(item.rows[0]!.id);
    }
    const history = (itemId: number | null, from: string | null, to: string, event: Omit<HistoryEvent, "to">) =>
      client.query(
        `INSERT INTO order_status_history (order_id, item_id, from_status, to_status, source, actor_id, reason, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [id, itemId, from, to, event.source, event.actorId ?? null, event.reason ?? null, event.at],
      );
    await history(null, null, "Pending", { at: o.createdAt, source: "RESTAURANT", actorId: o.restaurantId });
    let current = "Pending";
    for (const event of o.events) {
      for (const item of event.items ?? []) await history(itemIds[item.index]!, item.from, item.to, event);
      // The ready markers (Prepared) do not change the status.
      if (event.to === "Prepared") {
        await history(null, current, "Prepared", event);
      } else if (event.to !== current) {
        await history(null, current, event.to, event);
        current = event.to;
      }
    }
    const items = o.lines.length;
    await notify(o.storeId, "ORDER_CREATED", `New order #${code}: ${items} ${items === 1 ? "item" : "items"}.`, o.createdAt, {
      orderId: id,
    });
    counts.orders++;
    return { id, code };
  };

  const insertDelivery = async (d: {
    orderId: number; status: "PICKED_UP" | "DELIVERED"; goods: number; createdAt: Date; readyAt: Date; courier: Courier;
    assignedAt: Date; pickedUpAt: Date; deliveredAt?: Date; estimatedDeliveryAt: Date;
  }) => {
    const providerId = `mock_dlv_demo_${d.orderId}`;
    const delivery = await client.query<{ id: number }>(
      `INSERT INTO deliveries
         (order_id, provider, provider_delivery_id, status, price, cash_to_collect, ready_at, estimated_pickup_at,
          estimated_delivery_at, courier_id, courier_name, courier_phone, courier_vehicle, courier_assigned_at,
          picked_up_at, delivered_at, created_at, updated_at)
       VALUES ($1, 'mock', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17) RETURNING id`,
      [
        d.orderId, providerId, d.status, DELIVERY_PRICE, Math.round((d.goods + DELIVERY_PRICE) * 100) / 100, d.readyAt,
        d.pickedUpAt, d.estimatedDeliveryAt, d.courier.id, d.courier.name, d.courier.phone, d.courier.vehicle, d.assignedAt,
        d.pickedUpAt, d.deliveredAt ?? null, d.createdAt, d.deliveredAt ?? d.pickedUpAt,
      ],
    );
    const events: [string, Date][] = [
      ["delivery.courier_assigned", d.assignedAt],
      ["delivery.picked_up", d.pickedUpAt],
      ...(d.deliveredAt ? ([["delivery.delivered", d.deliveredAt]] as [string, Date][]) : []),
    ];
    for (const [index, [type, occurredAt]] of events.entries()) {
      await client.query(
        `INSERT INTO delivery_events (delivery_id, provider, event_id, type, occurred_at, applied, received_at)
         VALUES ($1, 'mock', $2, $3, $4, true, $4)`,
        [delivery.rows[0]!.id, `${providerId}_evt_${index}`, type, occurredAt],
      );
    }
    return delivery.rows[0]!.id;
  };

  const goods = (lines: Line[]) =>
    Math.round(lines.filter((l) => l.status !== "Rejected").reduce((sum, l) => sum + (l.quantity ?? l.ordered) * l.product.price, 0) * 100) / 100;
  const p = (key: string) => products[key]!;
  const store = (at: Date, to: string, storeOwner: number, extra: Partial<HistoryEvent> = {}): HistoryEvent => ({
    at, to, source: "STORE", actorId: storeOwner, ...extra,
  });
  const deliveryTo = (r: { address: string; city: string; latitude: number; longitude: number }, estimatedAt: Date, readyAt: Date) => ({
    address: `${r.address}, ${r.city}`, latitude: r.latitude, longitude: r.longitude, feeEstimate: DELIVERY_PRICE, estimatedAt, readyAt,
  });

  // Waiting for the store's answer (pickup tomorrow, so the automatic rejection leaves them alone today).
  for (const o of [
    { storeOwner: storeId, restaurant: restaurantId, lines: [{ product: p("chicken"), ordered: 3 }, { product: p("bananas"), ordered: 4 }], minutes: 20, hours: 17 },
    { storeOwner: storeId, restaurant: bistroId, lines: [{ product: p("milk"), ordered: 10 }], minutes: 50, hours: 11 },
    { storeOwner: zrnoVisokoId, restaurant: bistroId, lines: [{ product: p("salmon"), ordered: 2 }], minutes: 35, hours: 10 },
  ]) {
    const createdAt = ago(o.minutes);
    await insertOrder({
      storeId: o.storeOwner, restaurantId: o.restaurant, status: "Pending", createdAt, pickupAt: at(tomorrow, o.hours),
      updatedAt: createdAt, events: [], lines: o.lines.map((l) => ({ ...l, status: "Pending" as const })),
    });
  }

  // Accepted, pickup tomorrow.
  {
    const createdAt = ago(180);
    const decidedAt = ago(150);
    const order = await insertOrder({
      storeId: zrnoVisokoId, restaurantId, status: "Confirmed", createdAt, decidedAt, pickupAt: at(tomorrow, 12), updatedAt: decidedAt,
      lines: [{ product: p("mince"), ordered: 2, status: "Confirmed" }, { product: p("shrimp"), ordered: 2, status: "Confirmed" }],
      events: [store(decidedAt, "Confirmed", zrnoVisokoId)],
    });
    await notify(restaurantId, "ORDER_ACCEPTED", `Your order #${order.code} was accepted.`, decidedAt, { orderId: order.id });
  }

  // Accepted and ready (the store marked it prepared), waiting for the pickup.
  {
    const createdAt = ago(240);
    const decidedAt = ago(210);
    const preparedAt = ago(30);
    const order = await insertOrder({
      storeId, restaurantId, status: "Confirmed", createdAt, decidedAt, preparedAt, pickupAt: upcoming(18), updatedAt: preparedAt,
      lines: [{ product: p("juice"), ordered: 6, status: "Confirmed" }],
      events: [store(decidedAt, "Confirmed", storeId), store(preparedAt, "Prepared", storeId)],
    });
    await notify(restaurantId, "ORDER_ACCEPTED", `Your order #${order.code} was accepted.`, decidedAt, { orderId: order.id });
  }

  // On its way: the courier picked it up and is heading to the restaurant. On the demo site
  // (DEMO_MODE=true) the demo courier (jobs/demoCourier.ts) treats it like any other delivery: its
  // pickup is more than 3 minutes ago, so the first run after the reset that finds the site in use
  // delivers it and the order becomes Completed. Without demo mode it stays as it is.
  {
    const createdAt = ago(70);
    const decidedAt = ago(65);
    const readyAt = ago(35);
    const assignedAt = ago(40);
    const pickedUpAt = ago(15);
    const estimatedAt = addMinutes(liveBase, 15);
    const lines: Line[] = [
      { product: p("tomatoes"), ordered: 3, status: "InDelivery" },
      { product: p("bread"), ordered: 10, status: "InDelivery" },
    ];
    const order = await insertOrder({
      storeId, restaurantId, status: "InDelivery", createdAt, decidedAt, preparedAt: readyAt, pickedUpAt,
      pickupAt: pickedUpAt, updatedAt: pickedUpAt, lines, delivery: deliveryTo(ukus, estimatedAt, readyAt),
      events: [
        store(decidedAt, "Confirmed", storeId),
        store(readyAt, "Prepared", storeId),
        { at: pickedUpAt, to: "InDelivery", source: "PROVIDER" },
      ],
    });
    await insertDelivery({
      orderId: order.id, status: "PICKED_UP", goods: goods(lines), createdAt: decidedAt, readyAt, courier: COURIERS[0]!,
      assignedAt, pickedUpAt, estimatedDeliveryAt: estimatedAt,
    });
    await notify(restaurantId, "ORDER_ACCEPTED", `Your order #${order.code} was accepted.`, decidedAt, { orderId: order.id });
  }

  // Picked up two days ago.
  {
    const createdAt = at(day(-2), 9.25);
    const decidedAt = at(day(-2), 9.6);
    const pickedUpAt = at(day(-2), 14.1);
    const order = await insertOrder({
      storeId, restaurantId, status: "Completed", createdAt, decidedAt, pickedUpAt, pickupAt: at(day(-2), 14), updatedAt: pickedUpAt,
      lines: [{ product: p("croissants"), ordered: 6, status: "Completed" }],
      events: [store(decidedAt, "Confirmed", storeId), store(pickedUpAt, "Completed", storeId)],
    });
    await notify(restaurantId, "ORDER_ACCEPTED", `Your order #${order.code} was accepted.`, decidedAt, { orderId: order.id });
    await notify(restaurantId, "ORDER_COMPLETED", `Pickup of order #${order.code} confirmed.`, pickedUpAt, { orderId: order.id });
  }

  // Delivered yesterday by a courier (it sold the croissants out), with the restaurant's rating.
  {
    const createdAt = at(day(-1), 10);
    const decidedAt = at(day(-1), 10.2);
    const readyAt = at(day(-1), 10.75);
    const assignedAt = at(day(-1), 10.6);
    const pickedUpAt = at(day(-1), 10.9);
    const deliveredAt = at(day(-1), 11.3);
    const lines: Line[] = [{ product: p("croissants"), ordered: 6, status: "Completed" }];
    const order = await insertOrder({
      storeId, restaurantId, status: "Completed", createdAt, decidedAt, preparedAt: readyAt, pickedUpAt,
      pickupAt: pickedUpAt, updatedAt: deliveredAt, lines, delivery: deliveryTo(ukus, deliveredAt, readyAt),
      events: [
        store(decidedAt, "Confirmed", storeId),
        store(readyAt, "Prepared", storeId),
        { at: pickedUpAt, to: "InDelivery", source: "PROVIDER" },
        { at: deliveredAt, to: "Completed", source: "PROVIDER" },
      ],
    });
    const deliveryId = await insertDelivery({
      orderId: order.id, status: "DELIVERED", goods: goods(lines), createdAt: decidedAt, readyAt, courier: COURIERS[1]!,
      assignedAt, pickedUpAt, deliveredAt, estimatedDeliveryAt: deliveredAt,
    });
    await notify(restaurantId, "ORDER_ACCEPTED", `Your order #${order.code} was accepted.`, decidedAt, { orderId: order.id });
    await notify(storeId, "PRODUCT_SOLD_OUT", "Kroasani sa maslacem is sold out.", decidedAt, { productId: p("croissants").id });
    for (const userId of [restaurantId, storeId]) {
      await notify(userId, "DELIVERY_DELIVERED", `Order #${order.code} was delivered.`, deliveredAt, { orderId: order.id });
    }
    const ratedAt = at(day(-1), 11.6);
    await client.query(
      `INSERT INTO courier_ratings (order_id, delivery_id, restaurant_id, provider, courier_id, courier_name, rating, comment,
                                    created_at, sent_at)
       VALUES ($1, $2, $3, 'mock', $4, $5, 5, 'Brza i ljubazna dostava.', $6, $6)`,
      [order.id, deliveryId, restaurantId, COURIERS[1]!.id, COURIERS[1]!.name, ratedAt],
    );
  }

  // Partly accepted three days ago (fewer potatoes than ordered, the apples rejected), then picked up.
  {
    const createdAt = at(day(-3), 9);
    const decidedAt = at(day(-3), 9.5);
    const pickedUpAt = at(day(-3), 13.1);
    const order = await insertOrder({
      storeId: zrnoZenicaId, restaurantId, status: "Completed", createdAt, decidedAt, pickedUpAt, pickupAt: at(day(-3), 13),
      updatedAt: pickedUpAt,
      lines: [
        { product: p("potatoes"), ordered: 10, quantity: 6, status: "Completed", reason: "NOT_ENOUGH_STOCK" },
        { product: p("apples"), ordered: 5, status: "Rejected", reason: "QUALITY" },
      ],
      events: [
        store(decidedAt, "Confirmed", zrnoZenicaId, {
          items: [{ index: 0, from: "Pending", to: "Confirmed" }, { index: 1, from: "Pending", to: "Rejected" }],
        }),
        store(pickedUpAt, "Completed", zrnoZenicaId),
      ],
    });
    await notify(restaurantId, "ORDER_PARTIALLY_ACCEPTED", `Your order #${order.code} was partly accepted.`, decidedAt, { orderId: order.id });
    await notify(restaurantId, "ORDER_COMPLETED", `Pickup of order #${order.code} confirmed.`, pickedUpAt, { orderId: order.id });
  }

  // Rejected yesterday.
  {
    const createdAt = at(day(-1), 15);
    const decidedAt = at(day(-1), 15.5);
    const order = await insertOrder({
      storeId, restaurantId, status: "Rejected", createdAt, decidedAt, pickupAt: at(day(-1), 18), updatedAt: decidedAt,
      lines: [{ product: p("bananas"), ordered: 5, status: "Rejected", reason: "NOT_ENOUGH_STOCK" }],
      events: [store(decidedAt, "Rejected", storeId)],
    });
    await notify(restaurantId, "ORDER_REJECTED", `Your order #${order.code} was rejected.`, decidedAt, { orderId: order.id });
  }

  // Cancelled by the restaurant yesterday, before the store answered.
  {
    const createdAt = at(day(-1), 11);
    const cancelledAt = at(day(-1), 11.4);
    const order = await insertOrder({
      storeId: zrnoZenicaId, restaurantId, status: "Cancelled", createdAt, pickupAt: at(day(-1), 16), updatedAt: cancelledAt,
      lines: [{ product: p("potatoes"), ordered: 8, status: "Cancelled" }],
      events: [{ at: cancelledAt, to: "Cancelled", source: "RESTAURANT", actorId: restaurantId }],
    });
    await notify(zrnoZenicaId, "ORDER_CANCELLED", `Order #${order.code} was cancelled by the restaurant.`, cancelledAt, { orderId: order.id });
  }

  // Accepted two days ago and never picked up: the midnight job cancelled it.
  {
    const createdAt = at(day(-2), 10);
    const decidedAt = at(day(-2), 10.5);
    const missedAt = at(day(-1), 0);
    const order = await insertOrder({
      storeId, restaurantId: bistroId, status: "Cancelled", createdAt, decidedAt, pickupAt: at(day(-2), 16), updatedAt: missedAt,
      lines: [{ product: p("vegetableMix"), ordered: 2, status: "Cancelled" }],
      events: [
        store(decidedAt, "Confirmed", storeId),
        { at: missedAt, to: "Cancelled", source: "SYSTEM", reason: MISSED_PICKUP_REASON },
      ],
    });
    await notify(bistroId, "ORDER_ACCEPTED", `Your order #${order.code} was accepted.`, decidedAt, { orderId: order.id });
    await notify(bistroId, "ORDER_PICKUP_MISSED", `Your order #${order.code} was cancelled because it was not picked up.`, missedAt, {
      orderId: order.id,
    });
    await notify(storeId, "ORDER_AUTO_CANCELLED_NOT_PICKED_UP", `Order #${order.code} was cancelled automatically because it was not picked up.`, missedAt, {
      orderId: order.id,
    });
  }

  // Earlier this month: sold-out products picked up or delivered.
  {
    const createdAt = at(day(-14), 12);
    const decidedAt = at(day(-14), 12.5);
    const pickedUpAt = at(day(-13), 10.1);
    const order = await insertOrder({
      storeId, restaurantId, status: "Completed", createdAt, decidedAt, pickedUpAt, pickupAt: at(day(-13), 10), updatedAt: pickedUpAt,
      lines: [{ product: p("oranges"), ordered: 8, status: "Completed" }],
      events: [store(decidedAt, "Confirmed", storeId), store(pickedUpAt, "Completed", storeId)],
    });
    await notify(restaurantId, "ORDER_ACCEPTED", `Your order #${order.code} was accepted.`, decidedAt, { orderId: order.id });
    await notify(restaurantId, "ORDER_COMPLETED", `Pickup of order #${order.code} confirmed.`, pickedUpAt, { orderId: order.id });
  }
  let problemOrder: { id: number; code: string };
  {
    const createdAt = at(day(-8), 9.5);
    const decidedAt = at(day(-8), 9.7);
    const readyAt = at(day(-8), 10.2);
    const assignedAt = at(day(-8), 10);
    const pickedUpAt = at(day(-8), 10.4);
    const deliveredAt = at(day(-8), 11.4);
    const lines: Line[] = [{ product: p("water"), ordered: 12, status: "Completed" }];
    problemOrder = await insertOrder({
      storeId: zrnoVisokoId, restaurantId: bistroId, status: "Completed", createdAt, decidedAt, preparedAt: readyAt, pickedUpAt,
      pickupAt: pickedUpAt, updatedAt: deliveredAt, lines, delivery: deliveryTo(lipa, at(day(-8), 10.9), readyAt),
      events: [
        store(decidedAt, "Confirmed", zrnoVisokoId),
        store(readyAt, "Prepared", zrnoVisokoId),
        { at: pickedUpAt, to: "InDelivery", source: "PROVIDER" },
        { at: deliveredAt, to: "Completed", source: "PROVIDER" },
      ],
    });
    await insertDelivery({
      orderId: problemOrder.id, status: "DELIVERED", goods: goods(lines), createdAt: decidedAt, readyAt, courier: COURIERS[2]!,
      assignedAt, pickedUpAt, deliveredAt, estimatedDeliveryAt: at(day(-8), 10.9),
    });
    await notify(bistroId, "ORDER_ACCEPTED", `Your order #${problemOrder.code} was accepted.`, decidedAt, { orderId: problemOrder.id });
    for (const userId of [bistroId, zrnoVisokoId]) {
      await notify(userId, "DELIVERY_DELIVERED", `Order #${problemOrder.code} was delivered.`, deliveredAt, { orderId: problemOrder.id });
    }
  }
  {
    const createdAt = at(day(-6), 8);
    const decidedAt = at(day(-6), 8.3);
    const pickedUpAt = at(day(-6), 9.1);
    const order = await insertOrder({
      storeId: zrnoKakanjId, restaurantId: bistroId, status: "Completed", createdAt, decidedAt, pickedUpAt, pickupAt: at(day(-6), 9),
      updatedAt: pickedUpAt, lines: [{ product: p("kifle"), ordered: 40, status: "Completed" }],
      events: [store(decidedAt, "Confirmed", zrnoKakanjId), store(pickedUpAt, "Completed", zrnoKakanjId)],
    });
    await notify(bistroId, "ORDER_ACCEPTED", `Your order #${order.code} was accepted.`, decidedAt, { orderId: order.id });
    await notify(bistroId, "ORDER_COMPLETED", `Pickup of order #${order.code} confirmed.`, pickedUpAt, { orderId: order.id });
  }

  // A problem the restaurant reported with the late delivery; the admin is on it.
  {
    const reportedAt = at(day(-8), 12);
    const repliedAt = at(day(-7), 9);
    const text = "Dostava je kasnila skoro pola sata, voda je stigla tek nakon početka ručka.";
    await client.query(
      `INSERT INTO order_problems (order_id, reporter_id, fulfilment_method, reason, text, status, admin_reply, replied_at,
                                   created_at, updated_at)
       VALUES ($1, $2, 'DELIVERY', 'LATE', $3, 'IN_PROGRESS', $4, $5, $6, $5)`,
      [problemOrder.id, bistroId, text, "Hvala na prijavi. Provjeravamo kašnjenje sa dostavnom službom.", repliedAt, reportedAt],
    );
    await notify(adminId, "ORDER_PROBLEM_REPORTED", `A problem was reported with order #${problemOrder.code}.`, reportedAt, {
      orderId: problemOrder.id, details: text,
    });
    await logAction(adminId, "UPDATE_ORDER_PROBLEM", repliedAt, { orderId: problemOrder.id });
  }

  // ----- Open credit requests -----
  const openAt = new Date(Math.max(inMonth(0.9).getTime(), Math.min(now.getTime(), ago(120).getTime())));
  {
    const requestId = await createCreditRequest(client, { request_type: "TOPUP", topup_package_id: packageId(20) }, {
      userId: storeId, requestedBy: storeId, source: "USER",
    }, openAt);
    await client.query("UPDATE credit_requests SET created_at = $2 WHERE credit_requests.id = $1", [requestId, openAt]);
    await notify(adminId, "CREDIT_REQUEST_CREATED", "New top-up request waiting for approval.", openAt, { creditRequestId: requestId });
  }
  {
    // A branch asks its headquarters for extra credits.
    const requestId = await createCreditRequest(client, { request_type: "TOPUP", topup_package_id: packageId(10) }, {
      userId: zrnoKakanjId, requestedBy: zrnoKakanjId, source: "BRANCH", status: "COMPANY_REVIEW",
    }, openAt);
    await client.query("UPDATE credit_requests SET created_at = $2 WHERE credit_requests.id = $1", [requestId, openAt]);
    await notify(hqId, "BRANCH_TOPUP_REQUESTED", "A branch asks for extra credits.", openAt, { creditRequestId: requestId, branchId: zrnoKakanjId });
  }

  // ----- Favorites, an announcement -----
  for (const [restaurant, favorite] of [[restaurantId, storeId], [restaurantId, zrnoVisokoId], [bistroId, zrnoVisokoId]] as const) {
    await client.query("INSERT INTO favorites (restaurant_id, store_id, created_at) VALUES ($1, $2, $3)", [
      restaurant, favorite, wall(at(day(-30), 12)),
    ]);
  }
  {
    const createdAt = at(day(-2), 9);
    const announcement = await client.query<{ id: number }>(
      `INSERT INTO announcements (admin_id, audience, title_bs, body_bs, title_en, body_en, expires_at, created_at)
       VALUES ($1, 'ALL', $2, $3, $4, $5, $6, $7) RETURNING id`,
      [
        adminId,
        "Dobro došli u demo",
        "Ovo je demo verzija platforme Još vrijedi. Slobodno isprobajte sve: podaci se vraćaju na početno stanje svake noći u 03:00.",
        "Welcome to the demo",
        "This is the demo of Još vrijedi. Feel free to try everything: the data is reset every night at 03:00.",
        addMinutes(now, 30 * 24 * 60),
        createdAt,
      ],
    );
    await logAction(adminId, "CREATE_ANNOUNCEMENT", createdAt, { announcementId: announcement.rows[0]!.id });
  }

  // ----- Reports: an expired one per account (its file deleted), a ready one queued for after COMMIT -----
  const reports: { userId: number; type: "sales" | "impact" | "branches" }[] = [
    { userId: restaurantId, type: "sales" },
    { userId: storeId, type: "sales" },
    { userId: hqId, type: "branches" },
  ];
  const queuedReportIds: number[] = [];
  for (const { userId, type } of reports) {
    const requestedAt = at(day(-10), 10);
    const finishedAt = addMinutes(requestedAt, 1);
    await client.query(
      `INSERT INTO report_requests (user_id, report_type, period_from, period_to, language, status, progress, row_count,
                                    requested_at, started_at, finished_at, expires_at)
       VALUES ($1, 'impact', $2, $3, 'bs', 'EXPIRED', 100, 3, $4, $4, $5, $6)`,
      [userId, day(-40), day(-11), requestedAt, finishedAt, addMinutes(finishedAt, 7 * 24 * 60)],
    );
    const queued = await client.query<{ id: number }>(
      `INSERT INTO report_requests (user_id, report_type, period_from, period_to, language, requested_at)
       VALUES ($1, $2, $3, $4, 'bs', $5) RETURNING id`,
      [userId, type, day(-30), today, addMinutes(now, -2)],
    );
    queuedReportIds.push(queued.rows[0]!.id);
    counts.reportRequests += 2;
  }

  const ledger = await client.query<{ count: string }>(
    "SELECT COUNT(*) AS count FROM credit_transactions JOIN users ON users.id = credit_transactions.user_id WHERE users.email = ANY($1)",
    [DEMO_EMAILS],
  );
  counts.creditTransactions = Number(ledger.rows[0]!.count);
  const requests = await client.query<{ count: string }>(
    "SELECT COUNT(*) AS count FROM credit_requests JOIN users ON users.id = credit_requests.user_id WHERE users.email = ANY($1)",
    [DEMO_EMAILS],
  );
  counts.creditRequests = Number(requests.rows[0]!.count);
  return { counts, queuedReportIds };
};

// Generates the queued reports once the demo's transaction is committed: each writes its CSV under
// REPORTS_DIR, becomes READY and notifies its user (REPORT_READY), as the report job does.
export const generateDemoReports = async (ids: number[]) => {
  for (const id of ids) await runReportRequest(id);
};
