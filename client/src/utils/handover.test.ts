import i18n from "../i18n/config.js";
import { relativeTimeText } from "./handover.js";

describe("relativeTimeText", () => {
  const t = i18n.getFixedT("bs");
  const now = new Date(2026, 11, 5, 12, 0).getTime();
  const at = (minutes: number) => new Date(now + minutes * 60_000).toISOString();

  it("counts down to a coming time", () => {
    expect(relativeTimeText(at(12), now, t)).toBe("za 12 min");
    expect(relativeTimeText(at(120), now, t)).toBe("za 2 h");
    expect(relativeTimeText(at(227), now, t)).toBe("za 3 h 47 min");
    expect(relativeTimeText(at(0), now, t)).toBe("sada");
  });

  it("shows the date once the time passed, never a negative count", () => {
    expect(relativeTimeText(at(-20), now, t)).toBe("05.12.2026.");
    expect(relativeTimeText(at(-21 * 60 - 22), now, t)).toBe("04.12.2026.");
  });
});
