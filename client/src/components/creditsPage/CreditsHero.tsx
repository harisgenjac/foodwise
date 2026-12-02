import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, ArrowUp, Gift, Hourglass } from "lucide-react";
import CreditRulesTip from "./CreditRulesTip.js";
import { formatDisplayDate } from "../../utils/expiry.js";
import {
  SUBSCRIPTION_SECTION,
  creditDaysLeft,
  darkUsageColor,
  formatCreditMonth,
  usagePercent,
} from "../../utils/credits.js";
import type { CreditSummary } from "../../types/index.js";

// The ring's radius and circumference in its 140×140 viewBox.
const RING_RADIUS = 54;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

const pillStyle = "flex h-9 items-center gap-2 rounded-full bg-white/10 px-3.5 text-sm font-semibold";

// This month's credits on a dark green card (design/credits/credits.png): the month with the rules
// tooltip, the available credits large in lime "od {total} kredita", a usage bar, pills (used, when
// they expire, donations are free) and a ring with the used share. The bar and the ring keep the
// usage colours (lime up to 70%, amber to 90%, red from 90%). Without a subscription it says so,
// with the link to the subscription section (or that the headquarters chooses a branch's plan).
function CreditsHero({ credits }: { credits: CreditSummary }) {
  const { t } = useTranslation();
  const monthNames = t("dashboard.months", { returnObjects: true }) as string[];
  // "Decembar 2026": the Bosnian month names are lower case.
  const name = formatCreditMonth(credits.periodStart, monthNames);
  const month = name.charAt(0).toUpperCase() + name.slice(1);
  const percent = usagePercent(credits.used, credits.total);
  const rounded = Math.round(percent);
  const color = darkUsageColor(percent);
  const daysLeft = creditDaysLeft(credits.periodEnd);
  const date = formatDisplayDate(credits.periodEnd);

  return (
    <section
      aria-labelledby="credits-hero-month"
      className="relative flex flex-wrap items-center gap-8 rounded-3xl bg-brand-900 p-6 text-white sm:p-8"
    >
      <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-[18px]">
        <div className="relative flex items-center gap-2">
          <h2 id="credits-hero-month" className="text-[15px] font-bold text-brand-200">
            {month}
          </h2>
          <CreditRulesTip />
        </div>

        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span data-testid="credits-available" className="text-[56px] leading-none font-extrabold tracking-[-0.03em] text-lime sm:text-[72px]">
            {credits.available}
          </span>
          <span data-testid="credits-total" className="text-xl font-semibold text-brand-100">
            {t("credits.page.ofTotal", { count: credits.total })}
          </span>
        </p>

        <div
          role="progressbar"
          aria-label={t("credits.page.usageLabel")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={rounded}
          aria-valuetext={t("credits.page.usedPercent", { percent: rounded })}
          className="h-2.5 overflow-hidden rounded-full bg-white/[0.16]"
        >
          <div className={`h-full rounded-full ${color.bar}`} style={{ width: `${percent}%` }} />
        </div>

        <ul className="flex flex-wrap gap-2.5">
          <li className={pillStyle}>
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
            {t("credits.page.usedPill", { count: credits.used })}
          </li>
          {credits.total > 0 && (
            <li className={pillStyle}>
              <Hourglass className="h-4 w-4" aria-hidden="true" />
              {daysLeft === 0
                ? t("credits.page.expiresToday", { date })
                : t("credits.page.expiresPill", { date, count: daysLeft })}
            </li>
          )}
          <li className={pillStyle}>
            <Gift className="h-4 w-4" aria-hidden="true" />
            {t("credits.page.donationsFree")}
          </li>
        </ul>

        {!credits.hasActiveSubscription && (
          <p className="flex flex-wrap items-center gap-2 rounded-xl bg-white/10 px-4 py-3 text-sm">
            {credits.managedByCompany
              ? t("credits.banner.companyNone", { company: credits.companyName ?? "" })
              : t("credits.page.noSubscription")}
            {!credits.managedByCompany && (
              <Link
                to={`/my-profile#${SUBSCRIPTION_SECTION}`}
                className="inline-flex items-center gap-1 font-semibold text-lime underline-offset-2 hover:underline"
              >
                {t("credits.banner.noneLink")}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
          </p>
        )}
      </div>

      <div className="mx-auto flex-none sm:mx-0">
        <svg
          role="img"
          aria-label={t("credits.page.usedPercent", { percent: rounded })}
          width="150"
          height="150"
          viewBox="0 0 140 140"
        >
          <circle cx="70" cy="70" r={RING_RADIUS} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="14" />
          {percent > 0 && (
            <circle
              data-testid="credits-ring"
              cx="70"
              cy="70"
              r={RING_RADIUS}
              fill="none"
              className={color.ring}
              strokeWidth="14"
              strokeLinecap="round"
              strokeDasharray={`${(percent / 100) * RING_LENGTH} ${RING_LENGTH}`}
              transform="rotate(-90 70 70)"
            />
          )}
          <text x="70" y="68" textAnchor="middle" fontSize="26" fontWeight="800" fill="#ffffff">
            {rounded}%
          </text>
          <text x="70" y="88" textAnchor="middle" fontSize="12" className="fill-brand-200">
            {t("credits.page.ringUsed")}
          </text>
        </svg>
      </div>
    </section>
  );
}

export default CreditsHero;
