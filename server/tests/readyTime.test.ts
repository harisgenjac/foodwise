import { parseReadyAt, READY_TIME_INVALID, READY_TIME_REQUIRED } from "../src/utils/readyTime.js";
import type { Schedule } from "../src/utils/schedule.js";

// Monday Nov 16, 2026, 11:00 in Sarajevo (10:00 UTC).
const NOW = new Date("2026-11-16T10:00:00.000Z");

const closingAt = (close: string): Schedule => ({
  mon: { open: "08:00", close },
  tue: null,
  wed: null,
  thu: null,
  fri: null,
  sat: null,
  sun: null,
});

describe("parseReadyAt", () => {
  it("accepts a time later today, with Z or an offset", () => {
    expect(parseReadyAt("2026-11-16T10:30:00.000Z", null, NOW)).toEqual({ readyAt: new Date("2026-11-16T10:30:00.000Z") });
    expect(parseReadyAt("2026-11-16T11:45:00+01:00", null, NOW)).toEqual({ readyAt: new Date("2026-11-16T10:45:00.000Z") });
    // Up to two minutes in the past (the time it took to send the dialog).
    expect(parseReadyAt("2026-11-16T09:59:00.000Z", null, NOW).error).toBeUndefined();
  });

  it("needs a time", () => {
    for (const value of [undefined, null, ""]) {
      expect(parseReadyAt(value, null, NOW)).toEqual({ error: READY_TIME_REQUIRED });
    }
  });

  it("refuses the past, another day, a time without a zone and anything that is no time", () => {
    for (const value of [
      "2026-11-16T09:50:00.000Z", // 10 minutes ago
      "2026-11-16T23:30:00.000Z", // 00:30 tomorrow in Sarajevo
      "2026-11-17T08:00:00.000Z",
      "2026-11-16T12:00:00",
      "soon",
      30,
    ]) {
      expect(parseReadyAt(value, null, NOW)).toEqual({ error: READY_TIME_INVALID });
    }
  });

  it("must be before the store closes today", () => {
    expect(parseReadyAt("2026-11-16T10:30:00.000Z", closingAt("12:00"), NOW).error).toBeUndefined(); // 11:30
    expect(parseReadyAt("2026-11-16T11:00:00.000Z", closingAt("12:00"), NOW).error).toBeUndefined(); // 12:00
    expect(parseReadyAt("2026-11-16T11:30:00.000Z", closingAt("12:00"), NOW)).toEqual({ error: READY_TIME_INVALID });
    expect(parseReadyAt("2026-11-16T22:00:00.000Z", closingAt("24:00"), NOW).error).toBeUndefined(); // 23:00
  });
});

// parseReadyAt with the default `now` (the system clock), faked at instants in Europe/Sarajevo.
// Instants are UTC; the comments give the Sarajevo wall time (CET = UTC+1, CEST = UTC+2).
describe("parseReadyAt on the system clock", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const ok = (value: string, schedule: Schedule | null = null) => expect(parseReadyAt(value, schedule).error).toBeUndefined();
  const refused = (value: string, schedule: Schedule | null = null) =>
    expect(parseReadyAt(value, schedule)).toEqual({ error: READY_TIME_INVALID });
  const sunday = (close: string): Schedule => ({ ...closingAt(close), mon: null, sun: { open: "00:00", close } });

  it("in the morning takes a time later today", () => {
    vi.setSystemTime(new Date("2026-12-01T09:00:00Z")); // Tue 10:00
    ok("2026-12-01T09:30:00Z"); // 10:30
    refused("2026-12-01T08:50:00Z"); // 09:50, ten minutes ago
  });

  it("from 23:55, five minutes ahead is already tomorrow", () => {
    vi.setSystemTime(new Date("2026-12-01T22:55:00Z")); // Tue 23:55
    ok("2026-12-01T22:58:00Z"); // 23:58
    refused("2026-12-01T23:00:00Z"); // Wed 00:00
  });

  it("at 00:01 takes the new Sarajevo day, and the two minutes of slack do not reach back into yesterday", () => {
    vi.setSystemTime(new Date("2026-12-01T23:01:00Z")); // Wed 2 Dec 00:01 (UTC still Tue)
    ok("2026-12-01T23:30:00Z"); // Wed 00:30
    refused("2026-12-01T22:59:30Z"); // Tue 23:59:30, within the slack but yesterday
    // Wednesday's hours apply (closingAt has hours on Monday only: Wednesday has none).
    ok("2026-12-02T10:30:00Z", { ...closingAt("12:00"), mon: null, wed: { open: "08:00", close: "12:00" } }); // 11:30
    refused("2026-12-02T11:30:00Z", { ...closingAt("12:00"), mon: null, wed: { open: "08:00", close: "12:00" } }); // 12:30
  });

  it("on a weekend uses that day's closing time", () => {
    vi.setSystemTime(new Date("2026-12-06T09:00:00Z")); // Sun 10:00
    ok("2026-12-06T12:00:00Z", sunday("13:00")); // 13:00, the closing time itself
    refused("2026-12-06T12:30:00Z", sunday("13:00")); // 13:30
  });

  it("on the spring DST Sunday (02:00 -> 03:00) reads the ready time in summer time", () => {
    vi.setSystemTime(new Date("2027-03-28T00:30:00Z")); // Sun 01:30 CET
    ok("2027-03-28T01:30:00Z"); // 03:30 CEST, an hour later
    ok("2027-03-28T00:59:00Z", sunday("03:00")); // 01:59 CET
    refused("2027-03-28T01:30:00Z", sunday("03:00")); // 03:30 CEST, after closing
    ok("2027-03-28T21:59:00Z"); // 23:59 CEST
    refused("2027-03-28T22:00:00Z"); // Mon 00:00
  });

  it("on the autumn DST Sunday (03:00 -> 02:00) compares instants, not wall times", () => {
    vi.setSystemTime(new Date("2026-10-25T00:30:00Z")); // Sun 02:30 CEST
    ok("2026-10-25T01:15:00Z"); // 02:15 CET, 45 minutes later on the clock that went back
    ok("2026-10-25T22:59:00Z"); // 23:59 CET
    refused("2026-10-25T23:00:00Z"); // Mon 00:00
    vi.setSystemTime(new Date("2026-10-25T01:30:00Z")); // Sun 02:30 CET
    refused("2026-10-25T00:45:00Z"); // 02:45 CEST: later on the wall clock, but 45 minutes ago
  });
});
