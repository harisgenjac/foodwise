import { useState } from "react";
import { isValidPeriod, presetPeriod, type Preset } from "../../utils/reportPeriods.js";

interface ReportPeriod {
  from: string;
  to: string;
}

// The chosen period of the report request dialog: a preset (this month unless `initial` says
// otherwise) or custom dates.
export const useReportPeriod = (initial: Exclude<Preset, "custom"> = "thisMonth") => {
  const [preset, setPreset] = useState<Preset>(initial);
  const [period, setPeriod] = useState<ReportPeriod>(() => presetPeriod(initial));

  const choosePreset = (next: Preset) => {
    setPreset(next);
    if (next !== "custom") setPeriod(presetPeriod(next));
  };

  const changeDate = (field: keyof ReportPeriod, value: string) => {
    setPreset("custom");
    setPeriod((current) => ({ ...current, [field]: value }));
  };

  // Both dates, `to` not before `from` and at most one year, like the server.
  const valid = isValidPeriod(period);

  return { preset, period, choosePreset, changeDate, valid };
};
