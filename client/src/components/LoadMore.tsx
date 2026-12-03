import { useTranslation } from "react-i18next";

interface LoadMoreProps {
  shown: number;
  total: number;
  fetching: boolean;
  onLoadMore: () => void;
  // The redesigned pages' look (design/my-products/): a green outlined pill.
  pill?: boolean;
  // Keeps "Prikazano X od Y" once everything is shown (design/orders/); the button still hides.
  alwaysShowCount?: boolean;
}

// "Showing 12 of 40" with a "Load more" button below a card list; hidden once everything is shown.
function LoadMore({ shown, total, fetching, onLoadMore, pill = false, alwaysShowCount = false }: LoadMoreProps) {
  const { t } = useTranslation();
  const done = shown >= total;
  if (done && !(alwaysShowCount && total > 0)) return null;

  return (
    <div className={`flex flex-col items-center ${pill ? "gap-2.5" : "gap-2"}`}>
      <p className={`text-sm ${pill ? "text-neutral-600" : "text-neutral-500"}`}>{t("common.showingOf", { shown, total })}</p>
      {!done && (
        <button
          type="button"
          onClick={onLoadMore}
          disabled={fetching}
          className={
            pill
              ? "h-11 cursor-pointer rounded-full border border-brand-800 bg-white px-6 text-[15px] font-bold text-brand-800 hover:bg-brand-50 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300 disabled:cursor-wait disabled:opacity-60"
              : "cursor-pointer rounded-xl border border-brand-200 bg-white px-6 py-2.5 text-sm font-semibold text-brand-800 transition-colors hover:bg-brand-50 disabled:cursor-wait disabled:opacity-60"
          }
        >
          {fetching ? t("common.loading") : t("common.loadMore")}
        </button>
      )}
    </div>
  );
}

export default LoadMore;
