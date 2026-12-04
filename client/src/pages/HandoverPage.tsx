import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Info, PackageCheck, ShoppingBag, Truck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import LoadingSpinner from "../components/LoadingSpinner.js";
import LoadErrorState from "../components/product/LoadErrorState.js";
import EmptyCard from "../components/common/EmptyCard.js";
import Tabs from "../components/common/Tabs.js";
import HandoverCodeBox from "../components/handover/HandoverCodeBox.js";
import HandoverRow from "../components/handover/HandoverRow.js";
import HandoverConfirmModal from "../components/handover/HandoverConfirmModal.js";
import HandoverHistory from "../components/handover/HandoverHistory.js";
import { useLiveOrderRefresh } from "../context/LiveEventsContext.js";
import { useFetch } from "../hooks/useFetch.js";
import { usePickupActions } from "../hooks/usePickupActions.js";
import { byArrival, isDelivery, matchingOrders, MIN_CODE_LENGTH, normalizeCode, readyForHandover } from "../utils/handover.js";
import type { Order } from "../types/index.js";

type HandoverTab = "today" | "history";
type Filter = "all" | "pickup" | "delivery";

// Predaja, the store's handover page (design/handover/; the route stays /pickups). "Danas": the code
// box (the restaurant or the courier says the code, the matching orders get a green outline and the
// first scrolls into view; Enter on a single matching pickup opens its confirmation), then today's
// orders marked ready in Priprema and still at the store, by the time the other side comes, filtered
// by who comes. A pickup is handed over with "Predaj" (POST /orders/:id/complete); a delivery leaves
// with the courier. "Predano": the history (HandoverHistory). Everything updates live.
function HandoverPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<HandoverTab>("today");
  const [code, setCode] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [now, setNow] = useState(() => Date.now());
  const rowRefs = useRef(new Map<number, HTMLElement>());

  // Today's list is loaded on both tabs: the Danas tab shows its count.
  const { data: today, loading, error, refetch } = useFetch<Order>("/orders/pickups", "orders", { scope: "today" });
  // After a handover the code box is cleared for the next one.
  const actions = usePickupActions(() => {
    setCode("");
    refetch();
  });

  // A new acceptance, an order marked ready, the courier's progress or a cancel update the list live.
  useLiveOrderRefresh(refetch);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const ready = useMemo(() => today.filter(readyForHandover).sort(byArrival), [today]);
  const pickupCount = ready.filter((order) => !isDelivery(order)).length;
  const deliveryCount = ready.length - pickupCount;
  const passes = (order: Order) => filter === "all" || (filter === "delivery") === isDelivery(order);
  const shown = ready.filter(passes);

  const matches = useMemo(() => matchingOrders(ready, code), [ready, code]);
  const matchIds = useMemo(() => new Set(matches.map((order) => order.id)), [matches]);
  const searching = normalizeCode(code).length >= MIN_CODE_LENGTH;
  const firstMatchId = matches[0]?.id;

  // A match hidden by the filter brings every order back.
  const changeCode = (value: string) => {
    setCode(value);
    if (matchingOrders(ready, value).some((order) => !passes(order))) setFilter("all");
  };

  // A new first match scrolls into view (a live refresh of the list does not scroll).
  useEffect(() => {
    if (firstMatchId !== undefined) rowRefs.current.get(firstMatchId)?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
  }, [firstMatchId]);

  const submitCode = () => {
    const pickups = matches.filter((order) => !isDelivery(order));
    if (matches.length === 1 && pickups.length === 1) actions.request("complete", pickups[0]!);
  };

  const pending = actions.pending ? today.find((order) => order.id === actions.pending!.order.id) : undefined;

  const filters: { key: Filter; label: string; count: number; icon?: LucideIcon }[] = [
    { key: "all", label: t("handover.filters.all"), count: ready.length },
    { key: "pickup", label: t("handover.filters.pickup"), count: pickupCount, icon: ShoppingBag },
    { key: "delivery", label: t("handover.filters.delivery"), count: deliveryCount, icon: Truck },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1136px] flex-col gap-6 pb-10 font-jakarta text-neutral-900">
      <div className="flex items-center gap-4">
        <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-800">
          <PackageCheck className="h-6 w-6" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-[28px] font-extrabold tracking-[-0.02em] sm:text-[30px]">{t("handover.title")}</h1>
          <p className="mt-0.5 text-[15px] text-neutral-600">{t("handover.subtitle")}</p>
        </div>
      </div>

      <Tabs
        label={t("handover.title")}
        idPrefix="handover"
        active={tab}
        onChange={setTab}
        tabs={[
          { key: "today", label: t("handover.tabs.today"), ...(!loading && { count: ready.length }) },
          { key: "history", label: t("handover.tabs.history") },
        ]}
      />

      {tab === "today" ? (
        <div role="tabpanel" id="handover-panel-today" aria-labelledby="handover-tab-today" className="flex flex-col gap-6">
          <HandoverCodeBox value={code} onChange={changeCode} onSubmit={submitCode} noMatch={!loading && searching && matches.length === 0} />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold">{t("handover.readyTitle")}</h2>
            <div role="group" aria-label={t("handover.filters.label")} className="flex flex-wrap gap-2">
              {filters.map(({ key, label, count, icon: Icon }) => {
                const active = filter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilter(key)}
                    className={`flex h-11 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-bold focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300 sm:h-9 ${
                      active ? "border-brand-800 bg-brand-800 text-white" : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
                    }`}
                  >
                    {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
                    {label} {count}
                  </button>
                );
              })}
            </div>
          </div>

          {loading ? (
            <LoadingSpinner />
          ) : error && today.length === 0 ? (
            <LoadErrorState />
          ) : shown.length === 0 ? (
            <EmptyCard
              testId="handover-empty"
              icon={PackageCheck}
              title={t(ready.length === 0 ? "handover.empty" : "handover.emptyFilter")}
              text={t(ready.length === 0 ? "handover.emptyText" : "handover.emptyFilterText")}
            />
          ) : (
            <div className="flex flex-col gap-3">
              {shown.map((order) => (
                <HandoverRow
                  key={order.id}
                  ref={(node) => {
                    if (node) rowRefs.current.set(order.id, node);
                    else rowRefs.current.delete(order.id);
                  }}
                  order={order}
                  now={now}
                  highlighted={matchIds.has(order.id)}
                  onHandover={(o) => actions.request("complete", o)}
                />
              ))}
            </div>
          )}

          <p className="flex items-start gap-2 text-sm text-neutral-600">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {t("handover.footnote")}
          </p>
        </div>
      ) : (
        <div role="tabpanel" id="handover-panel-history" aria-labelledby="handover-tab-history">
          <HandoverHistory />
        </div>
      )}

      {actions.pending && pending && (
        <HandoverConfirmModal order={pending} busy={actions.busy} onClose={actions.close} onConfirm={actions.confirm} />
      )}
    </div>
  );
}

export default HandoverPage;
