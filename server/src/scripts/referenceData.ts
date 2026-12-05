// The reference data every environment needs (production, dev, tests, e2e, the demo): the cities
// profiles choose from (with coordinates for distances), the credit plans and the top-up packages.
// Categories and units are code constants (utils/), not tables. Written by the base seed
// (npm run seed:base) and again by the demo reset; safe to run any number of times.
import type { Queryable } from "./seedAccounts.js";

// Name, latitude, longitude. A new city is added at the end, so existing ids stay.
export const CITIES: readonly [string, number, number][] = [
  ["Sarajevo", 43.8563, 18.4131],
  ["Ilidža", 43.8297, 18.3108],
  ["Vogošća", 43.9006, 18.3439],
  ["Hadžići", 43.8228, 18.2014],
  ["Ilijaš", 43.95, 18.2717],
  ["Visoko", 43.9889, 18.1781],
  ["Breza", 44.0186, 18.2611],
  ["Kakanj", 44.13, 18.1206],
  ["Vareš", 44.1647, 18.3283],
  ["Olovo", 44.1278, 18.5814],
  ["Zenica", 44.2017, 17.9078],
  ["Žepče", 44.4267, 18.0381],
  ["Zavidovići", 44.4458, 18.1497],
  ["Maglaj", 44.545, 18.1003],
  ["Tešanj", 44.6114, 17.9858],
  ["Kladanj", 44.225, 18.6925],
  ["Banovići", 44.4086, 18.5294],
  ["Živinice", 44.4494, 18.6494],
  ["Tuzla", 44.5384, 18.6763],
  ["Lukavac", 44.5425, 18.525],
  ["Kalesija", 44.4411, 18.8708],
  ["Srebrenik", 44.7064, 18.4886],
  ["Gračanica", 44.7031, 18.3083],
];

// Name, credits per month, price (KM).
export const PLANS: readonly [string, number, number][] = [
  ["Basic", 20, 15],
  ["Standard", 50, 30],
  ["Pro", 150, 75],
];

// Credits, price (KM).
export const TOPUP_PACKAGES: readonly [number, number][] = [
  [10, 8],
  [20, 15],
  [50, 35],
];

// Inserts what is missing and brings existing rows (matched by their unique name or credits) up to
// date. Rows that are not in the lists stay: plans and packages are referenced by credit history.
export const seedReferenceData = async (db: Queryable) => {
  for (const [name, latitude, longitude] of CITIES) {
    await db.query(
      `INSERT INTO cities (name, latitude, longitude) VALUES ($1, $2, $3)
       ON CONFLICT (name) DO UPDATE SET latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude`,
      [name, latitude, longitude],
    );
  }
  for (const [name, credits, price] of PLANS) {
    await db.query(
      `INSERT INTO plans (name, credits_per_period, price) VALUES ($1, $2, $3)
       ON CONFLICT (name) DO UPDATE SET credits_per_period = EXCLUDED.credits_per_period, price = EXCLUDED.price`,
      [name, credits, price],
    );
  }
  for (const [credits, price] of TOPUP_PACKAGES) {
    await db.query(
      `INSERT INTO topup_packages (credits, price) VALUES ($1, $2)
       ON CONFLICT (credits) DO UPDATE SET price = EXCLUDED.price`,
      [credits, price],
    );
  }
  return { cities: CITIES.length, plans: PLANS.length, topupPackages: TOPUP_PACKAGES.length };
};
