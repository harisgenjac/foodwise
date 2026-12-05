import { fullDate } from "./dayGroups.js";
import { t } from "../test/utils.js";

describe("fullDate", () => {
  it("puts the month in the genitive after the day", () => {
    // 03.12.2026. is a Thursday.
    expect(fullDate("2026-12-03", t)).toBe("četvrtak, 3. decembra");
  });
});
