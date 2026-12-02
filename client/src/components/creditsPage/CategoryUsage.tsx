import { useTranslation } from "react-i18next";
import { usagePercent } from "../../utils/credits.js";
import type { CreditHistory } from "../../types/index.js";

// "Po kategorijama" (design/credits/credits.png): the year's used credits per product category,
// most used first, each bar measured against the most used one, with "N kredita". Charges without
// a category (should not happen) count as "Other".
function CategoryUsage({ categories }: { categories: CreditHistory["categories"] }) {
  const { t } = useTranslation();
  const names = t("categories", { returnObjects: true }) as Record<string, string>;

  const totals = new Map<string, number>();
  for (const row of categories) {
    const code = row.category ?? "Other";
    totals.set(code, (totals.get(code) ?? 0) + row.used);
  }
  const rows = [...totals.entries()].filter(([, used]) => used > 0).sort((a, b) => b[1] - a[1]);
  const max = rows[0]?.[1] ?? 0;

  if (rows.length === 0) return <p className="text-sm text-neutral-600">{t("credits.page.noUsage")}</p>;

  return (
    <ul className="grid gap-x-10 gap-y-4 md:grid-cols-2" aria-label={t("credits.page.byCategory")}>
      {rows.map(([code, used]) => (
        <li key={code} className="flex flex-col gap-1.5">
          <div className="flex justify-between gap-3 text-sm">
            <span className="truncate font-semibold text-neutral-900">{names[code] ?? code}</span>
            <span className="shrink-0 font-bold text-neutral-700 tabular-nums">
              {t("credits.profile.creditsCount", { count: used })}
            </span>
          </div>
          <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-[#f0efec]">
            <div
              data-testid={`category-bar-${code}`}
              className="h-full rounded-full bg-brand-800"
              style={{ width: `${usagePercent(used, max)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default CategoryUsage;
