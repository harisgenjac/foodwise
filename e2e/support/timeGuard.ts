import { test } from "@playwright/test";
import { sarajevoMinutesNow } from "./dates.js";

// Why some tests skip late in the evening: every time rule (a pickup only today and in the future,
// a delivery's ready time today, a Pending order rejected automatically at its pickup time) is
// checked by the server against its real clock and its database, in Europe/Sarajevo. Playwright's
// clock API only fakes the browser's time, so it cannot move these rules; a test that needs time
// left today cannot run in the last minutes of the day and is skipped there instead.

const DAY_MINUTES = 24 * 60;

// Minutes from `time` ("23:50") to midnight.
const minutesBeforeMidnight = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return DAY_MINUTES - (hours! * 60 + minutes!);
};

// Skips the calling test unless at least `minutes` are left until midnight in Sarajevo. Call it at
// the start of the test (before anything that needs cleaning up), or in a helper the test calls.
// In a beforeEach it skips that test; in a beforeAll it skips every test of the hook's scope.
export const skipUnlessMinutesLeft = (minutes: number, reason: string) => {
  const left = DAY_MINUTES - sarajevoMinutesNow();
  test.skip(left < minutes, `${reason} (${left} min left today in Sarajevo, the test needs ${minutes})`);
};

// The cart's pickup slots: every 30 minutes, the last at 23:30 (the e2e stores pick up all day).
// A test that picks a slot needs it on screen, so it is skipped from 23:26 (35 minutes left, a
// few minutes to reach the slot).
export const PICKUP_SLOT_MINUTES = 35;

// A delivery needs a ready time (or a scheduled time) later today: skipped in the last 45 minutes
// of the day.
export const DELIVERY_READY_MINUTES = 45;

// The store answers a Pending pickup order before its pickup time, or it is rejected automatically.
// An order sent through the API for `pickupTime` today leaves the test this long to answer it.
export const ORDER_ANSWER_MINUTES = 10;

// Skips the calling test unless a pickup at `pickupTime` today is still at least
// ORDER_ANSWER_MINUTES away (for 23:59: skipped from 23:50; for 23:50: from 23:41).
export const skipUnlessPickupAhead = (pickupTime: string) =>
  skipUnlessMinutesLeft(
    minutesBeforeMidnight(pickupTime) + ORDER_ANSWER_MINUTES,
    `a pickup at ${pickupTime} today needs ${ORDER_ANSWER_MINUTES} minutes to be answered`,
  );
