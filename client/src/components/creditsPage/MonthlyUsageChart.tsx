import { useTranslation } from "react-i18next";
import { usagePercent } from "../../utils/credits.js";
import type { CreditHistory } from "../../types/index.js";

type MonthState = "used" | "current" | "none";

interface MonthlyUsageChartProps {
  months: CreditHistory["months"];
  // This credit month (YYYY-MM-01): its label is bold green and its rest has not expired yet.
  currentMonth: string;
}

// The columns of "Potrošnja po mjesecima" (design/credits/credits.png): one per month, as tall as
// the month's credits, filled green up to the used share. Past months' unused credits are a grey
// column (they expired); this month's rest is lighter; months without a subscription and future
// months are a light dashed column without a value. Each column has a native tooltip, and the list
// reads "mjesec: used / total" to screen readers (the drawing is hidden from them). On phones the
// chart scrolls sideways inside its card.
function MonthlyUsageChart({ months, currentMonth }: MonthlyUsageChartProps) {
  const { t } = useTranslation();
  const monthNames = t("dashboard.months", { returnObjects: true }) as string[];
  const shortNames = t("credits.page.monthsShort", { returnObjects: true }) as string[];

  const stateOf = (month: CreditHistory["months"][number]): MonthState => {
    if (!month.hasSubscription || month.month > currentMonth) return "none";
    return month.month === currentMonth ? "current" : "used";
  };

  const describe = (month: CreditHistory["months"][number], index: number) => {
    const name = monthNames[index];
    if (month.month > currentMonth) return t("credits.page.monthFuture", { month: name });
    if (!month.hasSubscription) return t("credits.page.monthNoSubscription", { month: name });
    return t("credits.page.monthUsage", { month: name, used: month.used, total: month.total });
  };

  return (
    // relative: the screen reader labels (sr-only, absolute) stay inside the scroll box.
    <div className="relative -mx-1 overflow-x-auto px-1 pb-1">
      <ul className="grid h-[220px] min-w-[520px] grid-cols-12 items-end gap-2.5 pt-2" aria-label={t("credits.page.monthlyTitle")}>
        {months.map((month, index) => {
          const state = stateOf(month);
          const isCurrent = month.month === currentMonth;
          const label = describe(month, index);
          return (
            <li
              key={month.month}
              title={label}
              data-testid={`month-column-${index + 1}`}
              data-state={state}
              className="flex h-full flex-col items-center justify-end gap-2"
            >
              <span className="sr-only">{label}</span>
              <span aria-hidden="true" className="min-h-[18px] text-xs font-bold text-neutral-700 tabular-nums">
                {state === "none" ? "" : month.used}
              </span>
              <span
                aria-hidden="true"
                className={`flex h-40 w-full max-w-11 items-end overflow-hidden rounded-[10px] ${
                  state === "none"
                    ? "border border-dashed border-neutral-300 bg-neutral-100"
                    : state === "current"
                      ? "bg-[#f0efec]"
                      : "bg-neutral-300"
                }`}
              >
                {state !== "none" && (
                  <span
                    data-testid={`month-fill-${index + 1}`}
                    className={`block w-full rounded-t-[10px] ${state === "current" ? "bg-brand-800" : "bg-brand-700"}`}
                    style={{ height: `${usagePercent(month.used, month.total)}%` }}
                  />
                )}
              </span>
              <span
                aria-hidden="true"
                className={`text-xs ${isCurrent ? "font-extrabold text-brand-800" : "text-neutral-500"}`}
              >
                {shortNames[index]}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default MonthlyUsageChart;
