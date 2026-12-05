import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { pageItems } from "../../utils/pagination.js";

interface PaginationProps {
  total: number;
  limit: number;
  offset: number;
  onChange: (offset: number) => void;
}

// "11–20 of 120", previous/next and page numbers (1 … 4 5 6 … 12) as the app's 44 px pills; hidden
// when everything fits on one page.
function Pagination({ total, limit, offset, onChange }: PaginationProps) {
  const { t } = useTranslation();
  if (total <= limit) return null;

  const current = Math.floor(offset / limit) + 1;
  const totalPages = Math.ceil(total / limit);
  const goTo = (page: number) => onChange((page - 1) * limit);

  // The app's pills, 44 px tap targets on every screen.
  const focus = "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300";
  const buttonStyle = `inline-flex h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-full border border-neutral-200 bg-white px-3 text-sm font-bold text-neutral-700 transition-colors hover:bg-brand-50 hover:text-brand-800 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-white disabled:hover:text-neutral-700 sm:px-4 ${focus}`;
  const pageStyle = `h-11 min-w-11 rounded-full px-3 text-sm font-bold tabular-nums ${focus}`;

  // Below sm only the first, current and last page fit next to 44 px arrows, with an ellipsis for
  // each gap; the other numbers and the wide ellipses show from sm up.
  const items = pageItems(current, totalPages);
  const onPhone = (page: number) => page === 1 || page === current || page === totalPages;
  let lastOnPhone = 0;

  return (
    <nav aria-label={t("admin.common.pagination")} className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm font-semibold text-neutral-600">
        {t("admin.common.range", { from: offset + 1, to: Math.min(offset + limit, total), total })}
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={() => goTo(current - 1)} disabled={current === 1} className={buttonStyle}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">{t("admin.common.previous")}</span>
        </button>
        {items.map((item, index) => {
          if (item === "ellipsis") {
            return (
              <span key={`ellipsis-${index}`} className="hidden px-1 text-sm text-neutral-600 sm:inline" aria-hidden="true">
                …
              </span>
            );
          }
          const shown = onPhone(item);
          const phoneGap = shown && lastOnPhone > 0 && item - lastOnPhone > 1;
          if (shown) lastOnPhone = item;
          return (
            <Fragment key={item}>
              {phoneGap && (
                <span className="px-1 text-sm text-neutral-600 sm:hidden" aria-hidden="true">
                  …
                </span>
              )}
              <button
                type="button"
                onClick={() => goTo(item)}
                aria-label={t("admin.common.page", { page: item })}
                aria-current={item === current ? "page" : undefined}
                className={`${shown ? "" : "hidden sm:inline-block "}${pageStyle} ${
                  item === current
                    ? "cursor-default bg-brand-800 text-white"
                    : "cursor-pointer border border-neutral-200 bg-white text-neutral-700 transition-colors hover:bg-brand-50 hover:text-brand-800"
                }`}
              >
                {item}
              </button>
            </Fragment>
          );
        })}
        <button
          type="button"
          onClick={() => goTo(current + 1)}
          disabled={current === totalPages}
          className={buttonStyle}
        >
          <span className="sr-only sm:not-sr-only">{t("admin.common.next")}</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}

export default Pagination;
