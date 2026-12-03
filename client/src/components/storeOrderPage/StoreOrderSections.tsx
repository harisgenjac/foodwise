import { useEffect, useId, useState, type ReactNode } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Check, ChevronDown, Info, MapPin, Phone, Timer, type LucideIcon } from "lucide-react";
import OrderImage from "../order/OrderImage.js";
import { useTooltip } from "../common/InfoTooltip.js";
import { PAGE_CARD } from "../orderPage/styles.js";
import { formatClock } from "../../utils/delivery.js";
import { formatDotDate } from "../../utils/expiry.js";
import { historyDateTime, storeHistory } from "../../utils/storeOrderPage.js";
import type { OrderDetails } from "../../types/index.js";

export const FOCUS_RING = "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300";

// The current time, again every 30 s (the deadline chip says "danas" until midnight).
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const intervalId = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(intervalId);
  }, []);
  return now;
}

// "⏱ Odbija se automatski danas u 19:19 ⓘ" (the date when it is not today) for a Pending order, with
// a tooltip on hover, focus and tap: why, and what happens then (auto_reject_at, as AnswerDeadline).
export function DeadlineChip({ order }: { order: OrderDetails }) {
  const { t } = useTranslation();
  const now = useNow();
  const { buttonRef, cardId, open, buttonProps } = useTooltip();
  if (order.status !== "Pending" || !order.auto_reject_at) return null;

  const deadline = order.auto_reject_at;
  const time = formatClock(deadline);
  const today = new Date(deadline).toDateString() === new Date(now).toDateString();
  const text = today
    ? t("storeOrders.autoReject.titleToday", { time })
    : t("storeOrders.autoReject.titleDate", { date: formatDotDate(deadline), time });

  return (
    <span className="relative inline-flex">
      <button
        ref={buttonRef}
        type="button"
        data-testid="answer-deadline"
        {...buttonProps}
        className={`inline-flex min-h-8 cursor-help items-center gap-1.5 rounded-full bg-accent-50 px-3 py-1 text-left text-[13px] font-bold text-accent-800 ${FOCUS_RING}`}
      >
        <Timer className="h-4 w-4 shrink-0" aria-hidden="true" />
        {text}
        <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
      </button>
      <span
        id={cardId}
        role="tooltip"
        data-open={open}
        className={`pointer-events-none absolute top-[calc(100%+8px)] left-0 z-40 flex w-[min(320px,calc(100vw-140px))] flex-col gap-2 rounded-[14px] border border-neutral-200 bg-white px-4 py-3.5 text-left text-[13px] leading-normal font-medium text-neutral-900 shadow-[0_16px_40px_rgba(28,25,23,0.18)] transition-opacity duration-150 ${
          open ? "visible opacity-100" : "invisible opacity-0"
        }`}
      >
        <b className="text-sm">{t("storeOrderPage.deadlineTitle")}</b>
        <span>
          {order.fulfilment_method === "DELIVERY" ? (
            <Trans i18nKey="storeOrders.autoReject.delivery" components={{ b: <b /> }} />
          ) : (
            t("storeOrders.autoReject.pickup")
          )}
        </span>
        <span>{t("storeOrders.autoReject.after")}</span>
      </span>
    </span>
  );
}

export interface ProgressStep {
  key: string;
  label: string;
  // When the step was reached; null for a step not reached yet (or without a known time).
  time: string | null;
  reached: boolean;
}

// Prihvaćeno · Kurir dodijeljen · Kurir preuzeo · Dostavljeno: an ordered list, the last reached step
// marked with aria-current="step" and a halo.
export function DeliveryProgress({ steps }: { steps: ProgressStep[] }) {
  const { t } = useTranslation();
  const current = steps.reduce((last, step, index) => (step.reached ? index : last), -1);
  return (
    <ol aria-label={t("storeOrderPage.steps.label")} data-testid="delivery-progress" className="m-0 flex list-none px-0 pt-2">
      {steps.map((step, index) => {
        const next = steps[index + 1];
        return (
          <li
            key={step.key}
            data-testid="progress-step"
            data-state={step.reached ? "done" : "upcoming"}
            aria-current={index === current ? "step" : undefined}
            className="relative flex min-w-0 flex-1 flex-col items-center gap-2 px-1 text-center"
          >
            {next && (
              <span
                aria-hidden="true"
                className={`absolute top-[13px] right-[calc(-50%+14px)] left-[calc(50%+14px)] h-[3px] rounded-full ${
                  next.reached ? "bg-brand-800" : "bg-neutral-200"
                }`}
              />
            )}
            <span
              aria-hidden="true"
              className={`relative z-[1] flex h-7 w-7 items-center justify-center rounded-full border-2 ${
                step.reached ? "border-brand-800 bg-brand-800 text-white" : "border-neutral-300 bg-white"
              } ${index === current ? "shadow-[0_0_0_5px_var(--color-brand-100)]" : ""}`}
            >
              {step.reached && <Check className="h-4 w-4" strokeWidth={3} />}
            </span>
            <span
              className={`text-[13px] sm:text-sm ${index === current ? "font-extrabold text-neutral-900" : step.reached ? "font-bold text-neutral-900" : "font-bold text-neutral-600"}`}
            >
              {step.label}
            </span>
            {step.reached && step.time && <span className="text-xs text-neutral-600">{step.time}</span>}
          </li>
        );
      })}
    </ol>
  );
}

// One tile of the grey info block: an icon in a white box, a label and the value. The group holds
// only its dt and dd (a valid definition list), so the icon sits inside the dt, placed on the left.
export function Tile({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: ReactNode }) {
  return (
    <div data-testid="order-tile" className="relative flex min-h-10 min-w-0 flex-col justify-center pl-[52px]">
      <dt className="text-xs font-semibold text-neutral-600">
        <span
          aria-hidden="true"
          className="absolute top-1/2 left-0 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl border border-neutral-200 bg-white text-brand-800"
        >
          <Icon className="h-[18px] w-[18px]" />
        </span>
        {label}
      </dt>
      <dd className="text-[15px] font-extrabold break-words text-neutral-900">{value}</dd>
    </div>
  );
}

// A white card with a header button (icon, title, chevron) that opens and closes its content;
// closed at first.
function CollapsibleCard({ icon: Icon, title, testId, children }: { icon: LucideIcon; title: string; testId: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const baseId = useId();
  const buttonId = `${baseId}-button`;
  const panelId = `${baseId}-panel`;
  return (
    <section data-testid={testId} className={`${PAGE_CARD} px-5 py-4 sm:px-6`}>
      <h2 className="m-0">
        <button
          id={buttonId}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
          className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xl text-left ${FOCUS_RING}`}
        >
          <span className="flex items-center gap-2.5 text-lg font-extrabold text-neutral-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-brand-50 text-brand-800">
              <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            {title}
          </span>
          <ChevronDown
            className={`h-5 w-5 shrink-0 text-neutral-600 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>
      </h2>
      <div id={panelId} role="region" aria-labelledby={buttonId} hidden={!open} className="pt-4 pb-1">
        {children}
      </div>
    </section>
  );
}

// "Kupac": the restaurant's logo, name, city, address and phone.
export function BuyerCard({ order, icon }: { order: OrderDetails; icon: LucideIcon }) {
  const { t } = useTranslation();
  const restaurant = order.restaurant;
  const address = [restaurant.address, restaurant.city].filter(Boolean).join(", ");
  return (
    <CollapsibleCard icon={icon} title={t("orders.buyer")} testId="buyer-card">
      <div className="flex flex-col gap-3.5">
        <div className="flex items-center gap-3.5">
          <OrderImage logoUrl={restaurant.logo_url} className="h-[52px] w-[52px] shrink-0 rounded-2xl" />
          <div className="min-w-0">
            <p className="text-[17px] font-extrabold text-neutral-900">{restaurant.business_name || "–"}</p>
            <p className="text-[13px] text-neutral-600">
              {[t("storeOrderPage.restaurantKind"), restaurant.city].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 text-sm">
          {address && (
            <p className="flex items-center gap-2 text-neutral-700">
              <MapPin className="h-4 w-4 shrink-0 text-neutral-600" aria-hidden="true" />
              {address}
            </p>
          )}
          {restaurant.phone && (
            <a
              href={`tel:${restaurant.phone}`}
              className={`flex w-fit items-center gap-2 rounded-sm font-bold text-brand-800 hover:underline ${FOCUS_RING}`}
            >
              <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
              {restaurant.phone}
            </a>
          )}
        </div>
      </div>
    </CollapsibleCard>
  );
}

// "Historija": the status changes in the store's words, green dots, and for a Pending order a last
// grey dashed step "Čeka vašu odluku – najkasnije do …".
export function HistoryCard({ order, icon }: { order: OrderDetails; icon: LucideIcon }) {
  const { t } = useTranslation();
  const rows = storeHistory(order, t);
  const waiting = order.status === "Pending" && order.auto_reject_at;
  return (
    <CollapsibleCard icon={icon} title={t("orders.history.title")} testId="history-card">
      <ol className="m-0 flex list-none flex-col gap-3.5 p-0">
        {rows.map((row) => (
          <li key={row.key} data-testid="order-history" className="flex gap-3">
            <span aria-hidden="true" className="mt-1 h-3 w-3 shrink-0 rounded-full bg-brand-800" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-neutral-900">{row.text}</p>
              {row.reason && <p className="text-[13px] text-neutral-700">{row.reason}</p>}
              <time dateTime={row.at} className="text-[13px] text-neutral-600">
                {historyDateTime(row.at)}
              </time>
            </div>
          </li>
        ))}
        {waiting && (
          <li data-testid="history-waiting" className="flex gap-3">
            <span aria-hidden="true" className="mt-1 h-3 w-3 shrink-0 rounded-full border-2 border-dashed border-neutral-300" />
            <div>
              <p className="text-sm font-bold text-neutral-600">{t("storeOrderPage.history.awaiting")}</p>
              <p className="text-[13px] text-neutral-600">
                {t("storeOrderPage.history.awaitingUntil", { when: historyDateTime(order.auto_reject_at!) })}
              </p>
            </div>
          </li>
        )}
      </ol>
    </CollapsibleCard>
  );
}
