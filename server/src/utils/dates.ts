// Business dates (expiry, pickup, cron runs) follow the market's local day, not the host's time zone.
export const APP_TIMEZONE = process.env.APP_TIMEZONE || "Europe/Sarajevo";

// Today's date (or that of `now`) as YYYY-MM-DD in APP_TIMEZONE.
export const todayInAppTimezone = (now: Date = new Date()): string =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

// The wall-clock time of `now` in APP_TIMEZONE as HH:MM (00:00-23:59).
const timeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: APP_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export const timeInAppTimezone = (now: Date = new Date()): string => timeFormat.format(now);

// The offset of `timeZone` from UTC at an instant, in milliseconds (Sarajevo: +1 h, +2 h in summer).
const offsetFormats = new Map<string, Intl.DateTimeFormat>();
const zoneOffsetMs = (instantMs: number, timeZone: string): number => {
  let format = offsetFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    offsetFormats.set(timeZone, format);
  }
  const parts = Object.fromEntries(format.formatToParts(new Date(instantMs)).map((part) => [part.type, part.value]));
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return asUtc - (instantMs - (instantMs % 1000 + 1000) % 1000);
};

const WALL_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?$/;

// A wall-clock time without a zone ("2026-12-07 14:30:00.123456", what PostgreSQL returns for a
// `timestamp without time zone`) as the instant it names in `timeZone`, whatever the process's
// TZ. Around a DST change it follows PostgreSQL's own rule (timestamp → timestamptz): a time the
// clocks skip gets the offset from before the change (02:30 on the spring Sunday is 03:30 summer
// time), a time that happens twice gets the offset from after it (standard time). Anything that is
// not a plain timestamp (e.g. 'infinity') is returned as it is.
const HALF_DAY_MS = 14 * 60 * 60 * 1000;
export const wallTimeToDate = (value: string, timeZone: string): Date | string => {
  const match = WALL_TIME_PATTERN.exec(value);
  if (!match) return value;
  const [, year, month, day, hour, minute, second, fraction = ""] = match;
  const wallMs = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second));
  const millis = Number(fraction.padEnd(3, "0").slice(0, 3));
  // The zone's offsets on either side of this wall time (the same two unless a DST change is near).
  const offsets = [...new Set([zoneOffsetMs(wallMs - HALF_DAY_MS, timeZone), zoneOffsetMs(wallMs + HALF_DAY_MS, timeZone)])];
  const fitting = offsets.filter((offset) => zoneOffsetMs(wallMs - offset, timeZone) === offset);
  // One fitting offset: the usual case. None (the gap) or two (the repeated hour): the smaller one,
  // which is the offset before a spring change and after an autumn change.
  const offset = fitting.length === 1 ? fitting[0]! : Math.min(...offsets);
  return new Date(wallMs - offset + millis);
};

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME_PATTERN =
  /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

// A real calendar date in YYYY-MM-DD form (rejects 2026-02-31).
export const isValidDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};

// A date with an optional time, in a form PostgreSQL parses the same way as JavaScript.
export const isValidDateTime = (value: unknown): value is string =>
  typeof value === "string" &&
  DATE_TIME_PATTERN.test(value) &&
  isValidDate(value.slice(0, 10)) &&
  !Number.isNaN(new Date(value).getTime());
