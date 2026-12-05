import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, ArrowUp, Gift, Hourglass } from "lucide-react";
import CreditRulesTip from "./CreditRulesTip.js";
import CreditsHeroCard from "./CreditsHeroCard.js";
import { formatDisplayDate } from "../../utils/expiry.js";
import { SUBSCRIPTION_SECTION, creditDaysLeft, formatCreditMonth } from "../../utils/credits.js";
import type { CreditSummary } from "../../types/index.js";

// A store's credits this month (design/credits/credits.png) in the shared dark card: the month with
// the rules tooltip, pills (used, when they expire, donations are free). Without a subscription it
// says so, with the link to the subscription section (or that the headquarters chooses a branch's plan).
function CreditsHero({ credits }: { credits: CreditSummary }) {
  const { t } = useTranslation();
  const monthNames = t("dashboard.months", { returnObjects: true }) as string[];
  // "Decembar 2026": the Bosnian month names are lower case.
  const name = formatCreditMonth(credits.periodStart, monthNames);
  const month = name.charAt(0).toUpperCase() + name.slice(1);
  const daysLeft = creditDaysLeft(credits.periodEnd);
  const date = formatDisplayDate(credits.periodEnd);

  const pills = [{ key: "used", icon: ArrowUp, text: t("credits.page.usedPill", { count: credits.used }) }];
  if (credits.total > 0) {
    pills.push({
      key: "expires",
      icon: Hourglass,
      text: daysLeft === 0 ? t("credits.page.expiresToday", { date }) : t("credits.page.expiresPill", { date, count: daysLeft }),
    });
  }
  pills.push({ key: "donations", icon: Gift, text: t("credits.page.donationsFree") });

  return (
    <CreditsHeroCard
      headingId="credits-hero-month"
      heading={month}
      headingAside={<CreditRulesTip />}
      available={credits.available}
      total={credits.total}
      used={credits.used}
      pills={pills}
    >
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
    </CreditsHeroCard>
  );
}

export default CreditsHero;
