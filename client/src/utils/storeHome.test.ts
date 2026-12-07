import { dayAndTime } from "./storeHome.js";
import { t } from "../test/utils.js";

// The store home's "danas u …" / "sutra u …" / date line. Today and tomorrow are calendar days, so
// they hold on the 23- and 25-hour DST days too. Times are local (Europe/Sarajevo in the tests).
describe("dayAndTime", () => {
  const line = (value: Date, now: Date) => dayAndTime(value, now.getTime(), t, "bs");

  it("says today, tomorrow or the date on an ordinary day", () => {
    // Wednesday 9 December 2026, 22:00.
    const now = new Date(2026, 11, 9, 22, 0);
    expect(line(new Date(2026, 11, 9, 23, 59), now)).toBe("danas u 23:59");
    expect(line(new Date(2026, 11, 10, 0, 1), now)).toBe("sutra u 00:01");
    expect(line(new Date(2026, 11, 10, 23, 59), now)).toBe("sutra u 23:59");
    expect(line(new Date(2026, 11, 11, 0, 0), now)).toBe("11. 12. u 00:00");
  });

  it("says tomorrow on the evening before the spring DST change (a 23-hour Sunday)", () => {
    // Saturday 27 March 2027, 23:30; the clocks go forward at 02:00 on Sunday.
    const now = new Date(2027, 2, 27, 23, 30);
    expect(line(new Date(2027, 2, 28, 1, 30), now)).toBe("sutra u 01:30");
    expect(line(new Date(2027, 2, 28, 23, 59), now)).toBe("sutra u 23:59");
    expect(line(new Date(2027, 2, 29, 0, 30), now)).not.toMatch(/^sutra/);
  });

  it("says tomorrow on the evening before the autumn DST change (a 25-hour Sunday)", () => {
    // Saturday 24 October 2026, 23:30; the clocks go back at 03:00 on Sunday.
    const now = new Date(2026, 9, 24, 23, 30);
    expect(line(new Date(2026, 9, 25, 1, 30), now)).toBe("sutra u 01:30");
    expect(line(new Date(2026, 9, 25, 23, 59), now)).toBe("sutra u 23:59");
    expect(line(new Date(2026, 9, 26, 0, 30), now)).not.toMatch(/^sutra/);
  });

  it("says tomorrow from just after midnight on the autumn DST day", () => {
    // Sunday 25 October 2026, 00:30 (CEST); now + 24 h would still be the 25th (23:30 CET).
    const now = new Date(2026, 9, 25, 0, 30);
    expect(line(new Date(2026, 9, 25, 23, 30), now)).toBe("danas u 23:30");
    expect(line(new Date(2026, 9, 26, 0, 30), now)).toBe("sutra u 00:30");
  });
});
