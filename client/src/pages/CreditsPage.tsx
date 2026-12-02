import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, Coins } from "lucide-react";
import api from "../api/axios.js";
import { useCredits } from "../context/CreditsContext.js";
import LoadingSpinner from "../components/LoadingSpinner.js";
import LoadErrorState from "../components/product/LoadErrorState.js";
import CreditsHero from "../components/creditsPage/CreditsHero.js";
import MonthlyUsageChart from "../components/creditsPage/MonthlyUsageChart.js";
import CategoryUsage from "../components/creditsPage/CategoryUsage.js";
import type { CreditHistory } from "../types/index.js";

// Credits are counted from the month they were introduced.
const FIRST_CREDIT_YEAR = 2026;

const cardStyle =
  "flex flex-col gap-5 rounded-[20px] border border-neutral-100 bg-white p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04),0_4px_16px_rgba(28,25,23,0.04)] sm:p-7";

// A store's Credits page (design/credits/): this month's credits in the hero (with the rules
// tooltip), "Potrošnja po mjesecima" for the chosen year and "Po kategorijama" for the same year,
// both from GET /credits/me/history.
function CreditsPage() {
  const { t } = useTranslation();
  const { credits } = useCredits();
  const currentYear = Number((credits?.periodStart ?? new Date().toISOString()).slice(0, 4));
  // null = the current year (known once the summary has loaded).
  const [chosenYear, setYear] = useState<number | null>(null);
  const year = chosenYear ?? currentYear;
  const [history, setHistory] = useState<CreditHistory | null>(null);
  const [historyError, setHistoryError] = useState(false);

  useEffect(() => {
    // The current year comes from the summary, so the history waits for it.
    if (!credits) return;
    let cancelled = false;
    setHistoryError(false);
    api
      .get("/credits/me/history", { params: { year } })
      .then((response) => {
        if (!cancelled) setHistory(response.data.history);
      })
      .catch((err) => {
        console.error("Error loading credit history:", err);
        if (!cancelled) setHistoryError(true);
      });
    return () => {
      cancelled = true;
    };
    // The used credits change with every page visit, so the history follows the summary.
  }, [year, credits]);

  if (!credits) return <LoadingSpinner />;

  const years = Array.from({ length: Math.max(1, currentYear - FIRST_CREDIT_YEAR + 1) }, (_, index) => currentYear - index);
  const historyBody = (content: (loaded: CreditHistory) => ReactNode) =>
    historyError ? <LoadErrorState /> : !history ? <LoadingSpinner /> : content(history);

  return (
    <div className="mx-auto flex max-w-[1136px] flex-col gap-6 pb-16 font-jakarta">
      <header className="flex items-center gap-4">
        <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-800">
          <Coins className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h1 className="text-[28px] font-extrabold tracking-[-0.02em] text-neutral-900 sm:text-[30px]">{t("credits.page.title")}</h1>
          <p className="mt-0.5 text-[15px] text-neutral-600">{t("credits.page.subtitle")}</p>
        </div>
      </header>

      <CreditsHero credits={credits} />

      <section className={cardStyle} aria-labelledby="credits-monthly">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="credits-monthly" className="text-xl font-extrabold text-neutral-900">
            {t("credits.page.monthlyTitle")}
          </h2>
          <label className="relative flex items-center">
            <span className="sr-only">{t("credits.page.year")}</span>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="h-11 cursor-pointer appearance-none rounded-full border border-neutral-200 bg-white pr-10 pl-4 text-base font-bold sm:text-sm text-neutral-900 outline-none focus:border-brand-800 focus:ring-[3px] focus:ring-brand-100"
            >
              {years.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 h-4 w-4 text-neutral-600" aria-hidden="true" />
          </label>
        </div>

        {historyBody((loaded) => (
          <>
            <MonthlyUsageChart months={loaded.months} currentMonth={credits.periodStart} />
            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-neutral-600" aria-label={t("credits.page.legend")}>
              <li className="flex items-center gap-2">
                <span aria-hidden="true" className="h-3 w-3 rounded bg-brand-800" />
                {t("credits.page.legendUsed")}
              </li>
              <li className="flex items-center gap-2">
                <span aria-hidden="true" className="h-3 w-3 rounded bg-neutral-300" />
                {t("credits.page.legendUnused")}
              </li>
              <li className="flex items-center gap-2">
                <span aria-hidden="true" className="h-3 w-3 rounded border border-dashed border-neutral-300 bg-neutral-100" />
                {t("credits.page.legendNone")}
              </li>
            </ul>
          </>
        ))}
      </section>

      {/* "Posljednje promjene" from the design is left out: no endpoint a store can call returns its
          credit entries yet (only the admin's ledger). */}
      <section className={cardStyle} aria-labelledby="credits-categories">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="credits-categories" className="text-xl font-extrabold text-neutral-900">
            {t("credits.page.byCategory")}
          </h2>
          <span className="text-[13px] text-neutral-600">{t("credits.page.categoriesPeriod", { year })}</span>
        </div>
        {historyBody((loaded) => (
          <CategoryUsage categories={loaded.categories} />
        ))}
      </section>
    </div>
  );
}

export default CreditsPage;
