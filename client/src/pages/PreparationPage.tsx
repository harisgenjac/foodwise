import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { ClipboardList } from "lucide-react";
import api, { apiErrorMessage } from "../api/axios.js";
import LoadingSpinner from "../components/LoadingSpinner.js";
import EmptyCard from "../components/common/EmptyCard.js";
import LoadErrorState from "../components/product/LoadErrorState.js";
import PreparationQueue, { type PreparationTab } from "../components/preparation/PreparationQueue.js";
import PreparationOrder, { type PrintKind } from "../components/preparation/PreparationOrder.js";
import PreparationPrint from "../components/preparation/PreparationPrint.js";
import { useLiveOrderRefresh } from "../context/LiveEventsContext.js";
import { useFetch } from "../hooks/useFetch.js";
import { orderCodeParam, preparedLines, pruneChecked, readChecked, weekdayDate, writeChecked } from "../utils/preparation.js";
import type { PackingOrder } from "../types/index.js";

// Priprema, the store's preparation of today's accepted orders (design/preparation/; the route stays
// /packing). The queue on the left ("U pripremi" / "Spremno", by ready time), the selected order on
// the right: the store ticks the items (kept in this browser only), marks the order ready (saved on
// the server; a pickup needs it before the handover) or moves it back, and prints a list or a bag
// label. ?order=CODE opens an order. It updates live. Phones were not designed: the queue stacks
// above the order.
function PreparationPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const { data: orders, loading, error, refetch } = useFetch<PackingOrder>("/orders/packing", "orders", {});
  const [tab, setTab] = useState<PreparationTab>("preparing");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  // The order asked for in ?order=CODE, applied once when the list first has it.
  const [wantedCode, setWantedCode] = useState(() => orderCodeParam(searchParams.get("order")));
  const [checks, setChecks] = useState<Record<number, number[]>>({});
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState<{ kind: PrintKind; orderId: number; at: Date } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useLiveOrderRefresh(refetch);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const preparing = useMemo(() => orders.filter((order) => !order.prepared_at), [orders]);
  const ready = useMemo(() => orders.filter((order) => order.prepared_at), [orders]);
  const tabOrders = tab === "preparing" ? preparing : ready;

  // The checks of the listed orders from this browser; the checks of orders that left Priprema go.
  useEffect(() => {
    if (loading || error) return;
    setChecks(Object.fromEntries(orders.map((order) => [order.id, readChecked(order.id)])));
    pruneChecked(orders.map((order) => order.id));
  }, [orders, loading, error]);

  // ?order=CODE selects that order on its tab; otherwise the selection stays on the tab, falling
  // back to its first order (after one was marked ready, handed over or cancelled).
  useEffect(() => {
    if (loading) return;
    if (wantedCode) {
      const wanted = orders.find((order) => order.code === wantedCode);
      setWantedCode(null);
      if (wanted) {
        setTab(wanted.prepared_at ? "ready" : "preparing");
        setSelectedId(wanted.id);
        return;
      }
    }
    if (!tabOrders.some((order) => order.id === selectedId)) setSelectedId(tabOrders[0]?.id ?? null);
  }, [loading, orders, tabOrders, selectedId, wantedCode]);

  const changeTab = (next: PreparationTab) => {
    setTab(next);
    setSelectedId((next === "preparing" ? preparing : ready)[0]?.id ?? null);
  };

  const selected = orders.find((order) => order.id === selectedId) ?? null;
  const checkedOf = useCallback((order: PackingOrder) => new Set(checks[order.id] ?? []), [checks]);

  const toggle = (order: PackingOrder, itemId: number) => {
    const current = checkedOf(order);
    if (current.has(itemId)) current.delete(itemId);
    else current.add(itemId);
    const ids = preparedLines(order).map((item) => item.id).filter((id) => current.has(id));
    writeChecked(order.id, ids);
    setChecks((all) => ({ ...all, [order.id]: ids }));
  };

  const send = async (order: PackingOrder, prepared: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      const response = prepared
        ? await api.post(`/orders/${order.id}/prepared`)
        : await api.delete(`/orders/${order.id}/prepared`);
      // Ready: its checks are no longer needed. Back to preparation: every item starts checked.
      const ids = prepared ? [] : preparedLines(order).map((item) => item.id);
      writeChecked(order.id, ids);
      setChecks((all) => ({ ...all, [order.id]: ids }));
      toast.success(response.data.message);
      await refetch();
    } catch (err) {
      console.error(err);
      toast.error(apiErrorMessage(err) || t("orders.actionError"));
    } finally {
      setBusy(false);
    }
  };

  // Prints the chosen view once it is on the page; it leaves again after printing.
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(null);
    window.addEventListener("afterprint", done);
    window.print();
    return () => window.removeEventListener("afterprint", done);
  }, [printing]);

  const printed = printing ? orders.find((order) => order.id === printing.orderId) : undefined;

  return (
    <>
      <div className="mx-auto flex w-full max-w-[1136px] flex-col gap-6 pb-10 font-jakarta text-neutral-900 print:hidden">
        <div className="flex items-center gap-4">
          <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-800">
            <ClipboardList className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-[28px] font-extrabold tracking-[-0.02em] sm:text-[30px]">{t("packing.title")}</h1>
            <p className="mt-0.5 text-[15px] text-neutral-600">{t("packing.subtitle", { date: weekdayDate(new Date(now), t) })}</p>
          </div>
        </div>

        {loading ? (
          <LoadingSpinner />
        ) : error && orders.length === 0 ? (
          <LoadErrorState />
        ) : orders.length === 0 ? (
          <EmptyCard icon={ClipboardList} title={t("packing.emptyTitle")} text={t("packing.emptySubtitle")} />
        ) : (
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
            <PreparationQueue
              tab={tab}
              onTabChange={changeTab}
              preparing={preparing}
              ready={ready}
              selectedId={selectedId}
              onSelect={setSelectedId}
              checkedCount={(order) => preparedLines(order).filter((item) => checkedOf(order).has(item.id)).length}
              now={now}
            />
            {selected ? (
              <PreparationOrder
                key={selected.id}
                order={selected}
                checked={checkedOf(selected)}
                onToggle={(itemId) => toggle(selected, itemId)}
                onReady={() => send(selected, true)}
                onUnready={() => send(selected, false)}
                onPrint={(kind) => setPrinting({ kind, orderId: selected.id, at: new Date() })}
                busy={busy}
                now={now}
              />
            ) : (
              // An empty tab keeps the order's column, so the layout does not shrink.
              <div className="min-w-0 lg:flex-[999_1_520px]">
                <EmptyCard icon={ClipboardList} title={t(tab === "preparing" ? "packing.emptyPreparing" : "packing.emptyReady")} />
              </div>
            )}
          </div>
        )}
      </div>
      {printing && printed && <PreparationPrint kind={printing.kind} order={printed} printedAt={printing.at} />}
    </>
  );
}

export default PreparationPage;
