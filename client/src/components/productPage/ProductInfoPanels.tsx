import { useId, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import {
  ArrowRight,
  CalendarClock,
  CalendarPlus,
  ChevronDown,
  MapPin,
  Package,
  Phone,
  Scale,
  ShoppingBag,
  Store,
  Truck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import StoreAvatar from "../store/StoreAvatar.js";
import StoreKindChip from "../store/StoreKindChip.js";
import { formatNumber } from "../../utils/numbers.js";
import { formatKmDistance } from "../../utils/radius.js";
import { formatDate } from "../../utils/admin.js";
import { getDaysUntilExpiry } from "../../utils/expiry.js";
import { hoursRange, openState, openStateText } from "../../utils/storeHours.js";
import { hoursText, todayWeekday } from "../../utils/schedule.js";
import { formatPauseEnd, isPaused } from "../../utils/orderPause.js";
import { storeTone } from "../../utils/storeTone.js";
import type { Product, User } from "../../types/index.js";

type Panel = "product" | "store";

const CARD =
  "flex flex-col gap-5 rounded-[20px] border border-[#EEEDEB] bg-white px-5 py-5 shadow-[0_1px_2px_rgba(28,25,23,0.04),0_4px_16px_rgba(28,25,23,0.04)] sm:px-7 sm:py-6";

// One entry of a panel: an icon on its tone, the label, the value and a line under it.
function Fact({
  icon: Icon,
  label,
  value,
  line,
  tone = "brand",
  testId,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  line?: ReactNode;
  tone?: "brand" | "warning";
  testId: string;
}) {
  return (
    <div data-testid={testId} className="flex min-w-0 gap-3">
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
          tone === "warning" ? "bg-warning-100 text-warning-800" : "bg-brand-50 text-brand-800"
        }`}
      >
        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <dt className="text-[13px] text-neutral-600">{label}</dt>
        <dd className="mt-0.5 text-base font-extrabold break-words text-neutral-900">{value}</dd>
        {line && (
          <dd className={`text-[13px] ${tone === "warning" ? "text-warning-800" : "text-neutral-600"}`}>{line}</dd>
        )}
      </div>
    </div>
  );
}

// "Detalji proizvoda": what the hero does not show (no description, price or category).
function ProductPanel({ product }: { product: Product }) {
  const { t, i18n } = useTranslation();
  const units = t("units", { returnObjects: true }) as Record<string, string>;
  const available = parseFloat(product.available_quantity ?? product.quantity);
  const days = getDaysUntilExpiry(product);
  const expiry =
    days < 0
      ? null
      : days === 0
        ? t("productPage.expiresToday")
        : days === 1
          ? t("productPage.expiresTomorrow")
          : t("productPage.expiresInDays", { count: days });

  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-6 gap-y-[18px]">
      <Fact
        testId="fact-available"
        icon={Scale}
        label={t("productPage.available")}
        value={`${formatNumber(available, i18n.language, 3, 0)} ${product.unit}`}
        line={available > 0 ? t("productPage.orderLess") : null}
      />
      <Fact
        testId="fact-expiry"
        icon={CalendarClock}
        tone="warning"
        label={t("productPage.expiryDate")}
        value={formatDate(product.expiry_date)}
        line={expiry}
      />
      <Fact
        testId="fact-unit"
        icon={Package}
        label={t("productPage.packaging")}
        value={units[product.unit] || product.unit}
      />
      <Fact testId="fact-added" icon={CalendarPlus} label={t("productPage.added")} value={formatDate(product.created_at)} />
    </dl>
  );
}

// Today's pickup hours ("Danas 15:00 – 20:00", or "Danas zatvoreno") with the week under it.
function pickupFact(store: User, t: TFunction) {
  const schedule = store.pickup_schedule;
  if (!schedule) return { value: "—", line: t("storePage.notEntered") };
  const today = schedule[todayWeekday()];
  return {
    value: today ? t("productPage.todayHours", { hours: hoursRange(today) }) : t("storePage.closedToday"),
    line: hoursText(schedule, t),
  };
}

// "O prodavnici": the store's card in short, with a link to its page.
function StorePanel({ store, offers }: { store: User; offers: number }) {
  const { t, i18n } = useTranslation();
  const tone = storeTone(store.id);
  const state = openState(store.opening_schedule);
  const pickup = pickupFact(store, t);
  const paused = isPaused(store);
  const distance =
    store.distance_km !== null && store.distance_km !== undefined ? formatKmDistance(store.distance_km, i18n.language) : null;
  const address = [store.address, store.city].filter(Boolean).join(", ");

  return (
    <>
      <div className="flex flex-wrap items-center gap-4">
        <StoreAvatar
          store={store}
          decorative
          frameClassName="font-extrabold"
          style={{ backgroundColor: tone.soft, color: tone.strong }}
          className="h-[60px] w-[60px] rounded-[18px] text-[19px]"
        />
        <div className="min-w-0 flex-[1_1_200px]">
          <h2 className="text-xl font-extrabold break-words">
            <Link
              to={`/stores/${store.id}`}
              className="rounded-sm text-brand-800 underline-offset-[3px] hover:underline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
            >
              {store.business_name}
            </Link>
          </h2>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {state && (
              <span
                data-testid="panel-open-state"
                className={`inline-flex h-[26px] items-center gap-1.5 rounded-full px-2.5 text-xs font-bold ${
                  state.open ? "bg-brand-100 text-brand-800" : "bg-neutral-100 text-neutral-600"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${state.open ? "bg-brand-600" : "bg-neutral-500"}`} aria-hidden="true" />
                {openStateText(state, t)}
              </span>
            )}
            <StoreKindChip company={store.company_name} />
          </div>
        </div>
        {store.phone && (
          <a
            href={`tel:${store.phone}`}
            aria-label={t("productPage.callStore", { name: store.business_name })}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-800 transition-colors hover:bg-brand-100 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
          >
            <Phone className="h-5 w-5" aria-hidden="true" />
          </a>
        )}
      </div>

      <dl className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-x-6 gap-y-[18px] border-t border-[#EEEDEB] pt-[18px]">
        <Fact
          testId="fact-address"
          icon={MapPin}
          label={t("storePage.address")}
          value={address || "—"}
          line={distance ? t("productPage.distanceFromYou", { distance }) : null}
        />
        <Fact testId="fact-pickup" icon={ShoppingBag} label={t("storePage.pickup")} value={pickup.value} line={pickup.line} />
        <Fact
          testId="fact-delivery"
          icon={Truck}
          label={t("storePage.delivery")}
          value={store.delivery_enabled ? t("storePage.offersDelivery") : t("storePage.noDelivery")}
          line={
            paused ? (
              <span className="font-bold text-accent-700">
                {t("storePage.paused", { until: formatPauseEnd(store.orders_paused_until ?? null, t) })}
              </span>
            ) : store.delivery_enabled && store.preparation_minutes ? (
              t("storePage.preparation", { minutes: store.preparation_minutes })
            ) : null
          }
        />
        <Fact
          testId="fact-contact"
          icon={Phone}
          label={t("storePage.contact")}
          value={
            store.phone ? (
              <a href={`tel:${store.phone}`} title={store.phone} className="block truncate hover:text-brand-800 hover:underline">
                {store.phone}
              </a>
            ) : (
              "—"
            )
          }
          line={
            store.email ? (
              <a href={`mailto:${store.email}`} title={store.email} className="block truncate hover:text-brand-800 hover:underline">
                {store.email}
              </a>
            ) : null
          }
        />
      </dl>

      <Link
        to={`/stores/${store.id}`}
        data-testid="panel-store-offers"
        className="inline-flex min-h-11 items-center justify-center gap-1.5 self-start rounded-full bg-brand-50 px-[18px] text-sm font-bold text-brand-800 transition-colors hover:bg-brand-100 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
      >
        {t("productPage.allStoreOffers", { count: offers })}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </>
  );
}

interface ProductInfoPanelsProps {
  product: Product;
  // The store's data (null until it loads or when it failed: "O prodavnici" is then left out).
  store: User | null;
  // The store's offers on the marketplace ("Sve ponude prodavnice (N)").
  offers: number;
}

// "Detalji proizvoda ▾" and "O prodavnici ▾" under the hero (design/product-details/): both closed
// when the page opens, one open at a time, a second click closes it.
function ProductInfoPanels({ product, store, offers }: ProductInfoPanelsProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<Panel | null>(null);
  const id = useId();
  const toggles: { key: Panel; label: string; icon: LucideIcon }[] = [
    { key: "product", label: t("productPage.productDetails"), icon: Package },
    ...(store ? [{ key: "store" as const, label: t("productPage.aboutStore"), icon: Store }] : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2.5">
        {toggles.map(({ key, label, icon: Icon }) => {
          const expanded = open === key;
          return (
            <button
              key={key}
              type="button"
              id={`${id}-${key}-toggle`}
              aria-expanded={expanded}
              aria-controls={`${id}-${key}`}
              onClick={() => setOpen(expanded ? null : key)}
              data-testid={`toggle-${key}`}
              className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-[18px] text-[15px] font-bold shadow-[0_1px_2px_rgba(28,25,23,0.04)] transition-colors focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300 sm:px-[22px] ${
                expanded
                  ? "border-brand-800 bg-brand-50 text-brand-800"
                  : "border-neutral-200 bg-white text-neutral-700 hover:border-brand-300"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
              <ChevronDown
                className={`h-4 w-4 transition-transform motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>

      {open === "product" && (
        <section id={`${id}-product`} aria-labelledby={`${id}-product-toggle`} data-testid="panel-product" className={CARD}>
          <ProductPanel product={product} />
        </section>
      )}
      {open === "store" && store && (
        <section id={`${id}-store`} aria-labelledby={`${id}-store-toggle`} data-testid="panel-store" className={CARD}>
          <StorePanel store={store} offers={offers} />
        </section>
      )}
    </div>
  );
}

export default ProductInfoPanels;
