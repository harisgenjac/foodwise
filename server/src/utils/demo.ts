import { normalizeEmail, validatePassword } from "./accounts.js";

// The public demo site (DEMO_MODE=true): the accounts written by the demo seed, the switch and the
// password. Kept apart from scripts/demoData.ts (which needs the services) so the middleware and
// the config endpoint can use it.

export const isDemoMode = () => process.env.DEMO_MODE === "true";

// Every account the demo seed writes (all with DEMO_PASSWORD). In demo mode their login and access
// cannot be changed by anyone (see middleware/demo.middleware.ts). No endpoint changes a login
// email, so the email identifies a seeded account.
export const DEMO_ACCOUNTS = {
  admin: "demo.admin@josvrijedi.ba",
  restaurant: "demo.restoran@josvrijedi.ba",
  bistro: "demo.bistro@josvrijedi.ba",
  store: "demo.trgovina@josvrijedi.ba",
  company: "demo.firma@josvrijedi.ba",
  branchVisoko: "filijala.visoko@josvrijedi.ba",
  branchKakanj: "filijala.kakanj@josvrijedi.ba",
  branchZenica: "filijala.zenica@josvrijedi.ba",
  // Stores with a profile only (no products, orders or credits).
  pekaraKora: "pekara.kora@josvrijedi.ba",
  mesnicaHrast: "mesnica.hrast@josvrijedi.ba",
  mlijecniKutak: "mlijecni.kutak@josvrijedi.ba",
  vocarnaSuncica: "vocarna.suncica@josvrijedi.ba",
  ribarnicaPlavo: "ribarnica.plavo@josvrijedi.ba",
  slasticarnaMedena: "slasticarna.medena@josvrijedi.ba",
} as const;
export const DEMO_EMAILS: readonly string[] = Object.values(DEMO_ACCOUNTS);

// The accounts offered on the login page's demo card, in this order (not the second restaurant, the
// branch logins or the profile-only stores).
export const DEMO_CARD_ACCOUNTS = [
  { role: "RESTAURANT", email: DEMO_ACCOUNTS.restaurant },
  { role: "STORE", email: DEMO_ACCOUNTS.store },
  { role: "COMPANY", email: DEMO_ACCOUNTS.company },
  { role: "ADMIN", email: DEMO_ACCOUNTS.admin },
] as const;

export const isDemoEmail = (email: unknown) =>
  typeof email === "string" && DEMO_EMAILS.includes(normalizeEmail(email));

// The answer to an action demo mode does not allow.
export const DEMO_NOT_AVAILABLE = "Not available in the demo version.";

// DEMO_PASSWORD, checked like any password the app accepts; throws without a valid one.
export const demoPasswordFromEnv = (): string => {
  const password = process.env.DEMO_PASSWORD;
  const error = validatePassword(password);
  if (error) throw new Error(`DEMO_PASSWORD is missing or not valid: ${error}`);
  return password!;
};
