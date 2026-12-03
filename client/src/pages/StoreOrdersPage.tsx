import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronDown, Hash, MapPin, ReceiptText, SearchX, ShoppingBag, Truck } from "lucide-react";
import LoadingSpinner from "../components/LoadingSpinner.js";
import EmptyCard from "../components/common/EmptyCard.js";
import FilterBar, { type ActiveFilter } from "../components/filters/FilterBar.js";
import FilterDrawer, { FilterField, FilterPills } from "../components/filters/FilterDrawer.js";
import { FILTER_SELECT_CLASS } from "../components/filters/SortField.js";
import StoreOrderCard from "../components/storeOrders/StoreOrderCard.js";
import OrderDecisionModal from "../components/order/OrderDecisionModal.js";
import LoadErrorState from "../components/product/LoadErrorState.js";
import CitySelect from "../components/form/CitySelect.js";
import PickupConfirmModal from "../components/pickup/PickupConfirmModal.js";
import LoadMore from "../components/LoadMore.js";
import { useLiveOrderRefresh } from "../context/LiveEventsContext.js";
import { useFetch } from "../hooks/useFetch.js";
import { usePagedLimit } from "../hooks/usePagedLimit.js";
import { CARD_PAGE_SIZE } from "../utils/pagination.js";
import { usePickupActions } from "../hooks/usePickupActions.js";
import type { Order } from "../types/index.js";
import { useAuth } from "../context/AuthContext.js";
import { useCities } from "../hooks/useCities.js";

const STATUSES: Order["status"][] = ["Pending", "Confirmed", "InDelivery", "Completed", "Rejected", "Cancelled"];
const METHODS = ["", "pickup", "delivery"] as const;
type Method = (typeof METHODS)[number];
// The page opens on the orders that wait for an answer.
export const DEFAULT_STATUS = "Pending";
const DRAWER_ID = "store-orders-filters";

const CODE_INPUT_CLASS =
  "h-12 w-full rounded-xl border border-neutral-200 bg-white pr-3.5 pl-11 text-base text-neutral-900 outline-none placeholder:text-neutral-500 focus:border-brand-800 focus:ring-[3px] focus:ring-brand-100 sm:text-[15px]";

// The store's orders (/orders, design/orders/): the header, the FilterBar (a search over the products
// and the restaurant's name, the order code, "Filteri" opening the drawer with the status, the method
// and the restaurant's city, "Očisti", the active filter chips), the order cards (StoreOrderCard)
// and "Prikaži još" by 12. It opens on Pending orders ("Status: Na čekanju", removable); the server
// keeps Pending first, then the newest. Odbij / Prihvati open the decision dialog; a confirmed pickup
// is marked as picked up or, when late, cancelled.
function StoreOrdersPage() {
  const { t } = useTranslation();
  // ?status= (the store home's "Čeka odgovor" card) sets the status filter when the page opens.
  const [searchParams] = useSearchParams();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [status, setStatus] = useState(() => {
    const initial = searchParams.get("status");
    return initial !== null && (STATUSES as string[]).includes(initial) ? initial : DEFAULT_STATUS;
  });
  const [method, setMethod] = useState<Method>("");
  const [cityId, setCityId] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [deciding, setDeciding] = useState<{ order: Order; step: "decide" | "reject" } | null>(null);
  // The store's preparation time, the default ready time of a delivery order it accepts.
  const { user } = useAuth();
  const { cities } = useCities();
  // 12 at a time; a filter change starts again from the first page, a reload keeps the limit.
  // The code is searched without its "#".
  const filters = { name: name.trim(), code: code.replace(/^#/, "").trim(), status, method, city_id: cityId };
  const { limit, loadMore } = usePagedLimit(CARD_PAGE_SIZE, JSON.stringify(filters));
  const { data: orders, total, error, loading, fetching, refetch } = useFetch<Order>("/orders/store", "orders", {
    ...filters,
    limit,
  });

  const pickupActions = usePickupActions(refetch);

  // A new order, a withdrawal or the courier's progress updates the list live.
  useLiveOrderRefresh(refetch);

  // Removes the search, the code and every filter, the default status too (as its chip's ×).
  const clearFilters = () => {
    setName("");
    setCode("");
    setStatus("");
    setMethod("");
    setCityId("");
  };

  const statusLabel = (value: string) => (value ? t(`orderStatus.${value}`) : t("storeOrders.allStatuses"));
  const methodLabel = (value: Method) => (value ? t(`myOrders.filters.method.${value}`) : t("storeOrders.allMethods"));
  const removeLabel = (filter: string) => t("listFilters.remove", { filter });
  const cityName = cities.find((city) => String(city.id) === cityId)?.name ?? "";

  const activeFilters: ActiveFilter[] = [];
  if (status) {
    activeFilters.push({
      key: "status",
      label: t("storeOrders.statusChip", { status: statusLabel(status) }),
      removeLabel: removeLabel(t("storeOrders.filterStatus")),
      onRemove: () => setStatus(""),
    });
  }
  if (method) {
    activeFilters.push({
      key: "method",
      label: t("storeOrders.methodChip", { method: methodLabel(method) }),
      removeLabel: removeLabel(t("storeOrders.filterMethod")),
      onRemove: () => setMethod(""),
    });
  }
  if (cityId) {
    activeFilters.push({
      key: "city",
      label: cityName,
      removeLabel: removeLabel(t("listFilters.city")),
      onRemove: () => setCityId(""),
    });
  }
  const canClear = name.trim() !== "" || code.trim() !== "" || activeFilters.length > 0;

  if (loading) {
    return <LoadingSpinner />;
  }

  const onlyDefault = !name.trim() && !code.trim() && !method && !cityId && status === DEFAULT_STATUS;
  let empty;
  if (!canClear) {
    empty = <EmptyCard testId="store-orders-empty" icon={ReceiptText} title={t("orders.storeEmptyTitle")} text={t("orders.storeEmptySubtitle")} />;
  } else if (onlyDefault) {
    empty = (
      <EmptyCard
        testId="store-orders-empty"
        icon={ReceiptText}
        title={t("storeOrders.noPendingTitle")}
        text={t("storeOrders.noPendingSubtitle")}
        action={{ label: t("storeOrders.showAll"), onClick: () => setStatus("") }}
      />
    );
  } else {
    empty = (
      <EmptyCard
        testId="store-orders-empty"
        icon={SearchX}
        title={t("storeOrders.noResultsTitle")}
        text={t("storeOrders.noResultsSubtitle")}
        action={{ label: t("filters.clear"), onClick: clearFilters }}
      />
    );
  }

  return (
    <div className="mx-auto flex max-w-[1136px] flex-col gap-6 pb-10 font-jakarta text-neutral-900">
      <div className="flex items-center gap-4">
        <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-800">
          <ReceiptText className="h-6 w-6" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-[28px] font-extrabold tracking-[-0.02em]">{t("orders.storeTitle")}</h1>
          <p className="mt-1 text-[15px] text-neutral-600">{t("orders.storeSubtitle")}</p>
        </div>
      </div>

      <FilterBar
        search={name}
        onSearchChange={setName}
        searchPlaceholder={t("storeOrders.searchPlaceholder")}
        activeFilters={activeFilters}
        onOpenFilters={() => setDrawerOpen(true)}
        filtersOpen={drawerOpen}
        drawerId={DRAWER_ID}
        onClear={clearFilters}
        canClear={canClear}
        fields={
          <label className="relative block min-w-0 flex-[1_1_100%] sm:flex-[0_1_300px]">
            <span className="sr-only">{t("orders.searchCode")}</span>
            <Hash className="pointer-events-none absolute top-1/2 left-3.5 h-[18px] w-[18px] -translate-y-1/2 text-neutral-500" aria-hidden="true" />
            <input
              type="text"
              placeholder={t("orders.searchCode")}
              maxLength={5}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9#]/g, ""))}
              className={CODE_INPUT_CLASS}
            />
          </label>
        }
      />

      {error && orders.length === 0 ? (
        <LoadErrorState />
      ) : orders.length === 0 ? (
        empty
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {orders.map((order) => (
            <StoreOrderCard
              key={order.id}
              order={order}
              onDecide={(chosen, step) => setDeciding({ order: chosen, step })}
              onComplete={(chosen) => pickupActions.request("complete", chosen)}
              onCancelOverdue={(chosen) => pickupActions.request("cancel-overdue", chosen)}
            />
          ))}
        </div>
      )}

      <LoadMore pill alwaysShowCount shown={orders.length} total={total ?? orders.length} fetching={fetching} onLoadMore={loadMore} />

      {drawerOpen && (
        <FilterDrawer id={DRAWER_ID} onClose={() => setDrawerOpen(false)} onClear={clearFilters} canClear={canClear}>
          <FilterPills
            label={t("storeOrders.filterStatus")}
            options={["", ...STATUSES].map((value) => ({ value, label: statusLabel(value) }))}
            value={status}
            onChange={setStatus}
          />
          <FilterPills
            label={t("storeOrders.filterMethod")}
            options={METHODS.map((value) => ({
              value,
              label: methodLabel(value),
              icon: value === "pickup" ? ShoppingBag : value === "delivery" ? Truck : undefined,
            }))}
            value={method}
            onChange={setMethod}
          />
          <FilterField label={t("listFilters.city")} htmlFor="store-orders-filter-city">
            <span className="relative block">
              <MapPin className="pointer-events-none absolute top-1/2 left-3.5 h-[18px] w-[18px] -translate-y-1/2 text-neutral-500" aria-hidden="true" />
              <CitySelect
                id="store-orders-filter-city"
                value={cityId}
                onChange={setCityId}
                emptyLabel={t("listFilters.allCities")}
                className={FILTER_SELECT_CLASS}
              />
              <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 h-[18px] w-[18px] -translate-y-1/2 text-neutral-600" aria-hidden="true" />
            </span>
          </FilterField>
        </FilterDrawer>
      )}

      {pickupActions.pending && (
        <PickupConfirmModal
          {...pickupActions.pending}
          busy={pickupActions.busy}
          onClose={pickupActions.close}
          onConfirm={pickupActions.confirm}
        />
      )}

      {deciding && (
        <OrderDecisionModal
          order={deciding.order}
          restaurant={deciding.order.business_name ?? ""}
          initialStep={deciding.step}
          fromCard
          onClose={() => setDeciding(null)}
          onDecided={refetch}
          {...(user?.preparation_minutes && { preparationMinutes: user.preparation_minutes })}
        />
      )}
    </div>
  );
}

export default StoreOrdersPage;
