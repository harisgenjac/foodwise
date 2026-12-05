import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { LucideIcon } from "lucide-react";
import { darkUsageColor, usagePercent } from "../../utils/credits.js";

// The ring's radius and circumference in its 140×140 viewBox.
const RING_RADIUS = 54;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

const pillStyle = "flex h-9 items-center gap-2 rounded-full bg-white/10 px-3.5 text-sm font-semibold";

interface CreditsHeroCardProps {
  // The heading's id (the section is labelled by it) and its content, e.g. the month and a tooltip.
  headingId: string;
  heading: ReactNode;
  // Next to the heading, e.g. the credit rules tooltip.
  headingAside?: ReactNode;
  available: number;
  total: number;
  used: number;
  // The pills under the bar, each an icon and a text.
  pills: { key: string; icon: LucideIcon; text: string }[];
  // Under the pills, e.g. a note that there is no subscription.
  children?: ReactNode;
}

// A month's credits on a dark green card (design/credits/credits.png, design/company/company-credits.html):
// the heading, the available credits large in lime "od {total} kredita", a usage bar, the pills and
// a ring with the used share. The bar and the ring keep the usage colours (lime up to 70%, amber to
// 90%, red from 90%). The store's CreditsHero and the headquarters' Credits page fill it.
function CreditsHeroCard({ headingId, heading, headingAside, available, total, used, pills, children }: CreditsHeroCardProps) {
  const { t } = useTranslation();
  const percent = usagePercent(used, total);
  const rounded = Math.round(percent);
  const color = darkUsageColor(percent);

  return (
    <section aria-labelledby={headingId} className="relative flex flex-wrap items-center gap-8 rounded-3xl bg-brand-900 p-6 text-white sm:p-8">
      <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-[18px]">
        <div className="relative flex items-center gap-2">
          <h2 id={headingId} className="text-[15px] font-bold text-brand-200">
            {heading}
          </h2>
          {headingAside}
        </div>

        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span data-testid="credits-available" className="text-[56px] leading-none font-extrabold tracking-[-0.03em] text-lime sm:text-[72px]">
            {available}
          </span>
          <span data-testid="credits-total" className="text-xl font-semibold text-brand-100">
            {t("credits.page.ofTotal", { count: total })}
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
          {pills.map(({ key, icon: Icon, text }) => (
            <li key={key} data-testid={`credits-pill-${key}`} className={pillStyle}>
              <Icon className="h-4 w-4" aria-hidden="true" />
              {text}
            </li>
          ))}
        </ul>

        {children}
      </div>

      <div className="mx-auto flex-none sm:mx-0">
        <svg role="img" aria-label={t("credits.page.usedPercent", { percent: rounded })} width="150" height="150" viewBox="0 0 140 140">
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

export default CreditsHeroCard;
