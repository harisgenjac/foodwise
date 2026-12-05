import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PackageOpen, Search, SearchX } from "lucide-react";
import DataTable, { type DataColumn } from "../common/DataTable.js";
import EmptyCard from "../common/EmptyCard.js";
import LoadingSpinner from "../LoadingSpinner.js";
import LoadErrorState from "../product/LoadErrorState.js";
import LoadMore from "../LoadMore.js";
import DateInput from "../form/DateInput.js";
import { formatKm } from "../dashboard/OfferCard.js";
import { useFetch } from "../../hooks/useFetch.js";
import { usePagedLimit } from "../../hooks/usePagedLimit.js";
import { useLiveOrderRefresh } from "../../context/LiveEventsContext.js";
import { CARD_PAGE_SIZE } from "../../utils/pagination.js";
import { toDateInput } from "../../utils/expiry.js";
import { DELIVERY_FAILED_STYLE, formatOrderCode } from "../../utils/orders.js";
import { formatDotDateTime, handoverStatus, productsSummary, type HandoverStatus } from "../../utils/handover.js";
import type { Order } from "../../types/index.js";

const STATUS_STYLES: Record<HandoverStatus, string> = {
  pickedUp: "bg-neutral-100 text-neutral-700",
  courierPickedUp: "bg-info-100 text-info-800",
  delivered: "bg-neutral-100 text-neutral-700",
  deliveryFailed: DELIVERY_FAILED_STYLE,
};

// Predaja's "Predano" tab (design/handover/handover-history): what left the shop, newest first
// (GET /orders/pickups?scope=completed, 12 at a time). The search matches the code, the restaurant
// or a product (`q`), the date field one day of the handover (`date`, today by default; emptied, every
// day). A table from md up, cards below (DataTable).
function HandoverHistory() {
  const { t, i18n } = useTranslation();
  const [q, setQ] = useState("");
  const [date, setDate] = useState(() => toDateInput(new Date()));
  const { limit, loadMore } = usePagedLimit(CARD_PAGE_SIZE, `${q}-${date}`);
  const { data: orders, total, loading, fetching, error, refetch } = useFetch<Order>("/orders/pickups", "orders", {
    scope: "completed",
    q,
    date,
    limit,
  });

  // A handover, or the courier's pickup or delivery, shows up live.
  useLiveOrderRefresh(refetch);

  const columns: DataColumn<Order>[] = [
    {
      id: "code",
      header: t("handover.history.code"),
      card: "title",
      cellClassName: "font-extrabold",
      cell: (order) => (
        <Link to={`/orders/${order.id}`} className="relative z-10 text-neutral-900 hover:underline">
          {formatOrderCode(order.code)}
        </Link>
      ),
    },
    {
      id: "restaurant",
      header: t("handover.history.restaurant"),
      cellClassName: "font-bold text-neutral-900",
      cell: (order) => order.business_name,
    },
    {
      id: "products",
      header: t("handover.history.products"),
      cellClassName: "text-neutral-700",
      cell: (order) => productsSummary(order, t),
    },
    {
      id: "status",
      header: t("handover.history.status"),
      card: "status",
      cell: (order) => {
        const status = handoverStatus(order);
        return (
          <span
            data-testid="handover-status"
            className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-extrabold whitespace-nowrap ${STATUS_STYLES[status]}`}
          >
            {t(`handover.history.statuses.${status}`)}
          </span>
        );
      },
    },
    {
      id: "handedOver",
      header: t("handover.history.handedOver"),
      cellClassName: "whitespace-nowrap text-neutral-700",
      cell: (order) => formatDotDateTime(order.picked_up_at ?? order.updated_at),
    },
    {
      id: "total",
      header: t("handover.history.total"),
      className: "text-right",
      cellClassName: "font-extrabold whitespace-nowrap text-brand-800",
      cell: (order) => formatKm(Number(order.total), i18n.language),
    },
  ];

  const filtered = q.trim() !== "" || date !== "";

  return (
    <div className="flex flex-col gap-4">
      <section className="overflow-hidden rounded-[20px] border border-[#EEEDEB] bg-white shadow-[0_1px_2px_rgba(28,25,23,0.04),0_4px_16px_rgba(28,25,23,0.04)]">
        <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:px-5">
          <div className="relative min-w-0 sm:flex-[2_1_260px]">
            <label htmlFor="handover-search" className="sr-only">
              {t("handover.history.searchLabel")}
            </label>
            <Search className="pointer-events-none absolute top-1/2 left-4 h-[18px] w-[18px] -translate-y-1/2 text-neutral-500" aria-hidden="true" />
            <input
              id="handover-search"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("handover.history.searchPlaceholder")}
              className="h-12 w-full rounded-xl border border-neutral-200 bg-white pr-4 pl-11 text-base text-neutral-900 placeholder:text-neutral-500 focus:border-brand-800 focus:ring-4 focus:ring-brand-100 focus:outline-none sm:text-[15px]"
            />
          </div>
          <div className="sm:flex-[1_1_180px]">
            <DateInput variant="card" hideLabel label={t("handover.history.dateLabel")} value={date} onChange={setDate} />
          </div>
        </div>

        {loading ? (
          <div className="pb-6">
            <LoadingSpinner />
          </div>
        ) : error && orders.length === 0 ? (
          <div className="px-4 pb-6">
            <LoadErrorState />
          </div>
        ) : orders.length === 0 ? (
          <div className="px-4 pb-5 sm:px-5">
            {filtered ? (
              <EmptyCard testId="handover-history-empty" icon={SearchX} title={t("handover.history.noResults")} text={t("handover.history.noResultsText")} />
            ) : (
              <EmptyCard testId="handover-history-empty" icon={PackageOpen} title={t("handover.history.empty")} text={t("handover.history.emptyText")} />
            )}
          </div>
        ) : (
          <DataTable
            label={t("handover.history.table")}
            rows={orders}
            columns={columns}
            rowKey={(order) => order.id}
            rowTestId={(order) => `handover-history-${order.id}`}
            embedded
            className="px-4 pb-4 md:px-0 md:pb-0"
            theadClassName="bg-neutral-50 text-left text-xs font-bold tracking-[0.04em] text-neutral-600 uppercase"
            headCellClassName="px-5 py-2.5"
            bodyCellClassName="px-5 py-3.5 text-sm"
            tbodyClassName="divide-y divide-neutral-100"
          />
        )}
      </section>

      {!loading && orders.length > 0 && (
        <LoadMore pill shown={orders.length} total={total ?? orders.length} fetching={fetching} onLoadMore={loadMore} />
      )}
    </div>
  );
}

export default HandoverHistory;
