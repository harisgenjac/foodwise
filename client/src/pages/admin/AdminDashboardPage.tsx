import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  ReceiptText,
  Coins,
  HeartHandshake,
  Inbox,
  Leaf,
  Package,
  ShieldCheck,
  Store,
  UserPlus,
  WalletCards,
} from "lucide-react";
import api from "../../api/axios.js";
import PageHeader from "../../components/common/PageHeader.js";
import StatCard from "../../components/dashboard/StatCard.js";
import { BUTTON_PRIMARY } from "../../components/common/buttonStyles.js";
import LoadingSpinner from "../../components/LoadingSpinner.js";
import LoadErrorState from "../../components/product/LoadErrorState.js";
import OverviewPanel from "../../components/admin/overview/OverviewPanel.js";
import DistributionBar from "../../components/admin/overview/DistributionBar.js";
import AttentionList from "../../components/admin/overview/AttentionList.js";
import { formatCreditMonth, usagePercent } from "../../utils/credits.js";
import { formatSavedFood } from "../../utils/savedFood.js";
import { formatNumber } from "../../utils/numbers.js";
import { formatPrice } from "../../utils/format.js";
import type { AdminStats } from "../../types/index.js";

// Bar colors by meaning (the design system's chart rules): brand for the main series, accent for
// the second, neutral for closed or removed items, and the status colours where a bar shows
// statuses (success, warning, danger, info). Similar hues are not neighbours. Every bar has a
// legend with counts.
const ORDER_COLORS = {
  Confirmed: "bg-success-500",
  Completed: "bg-brand-800",
  InDelivery: "bg-info-500",
  Pending: "bg-warning-500",
  Cancelled: "bg-neutral-400",
  Rejected: "bg-danger-600",
} as const;
const PRODUCT_COLORS = { active: "bg-brand-800", sold: "bg-accent-500", expired: "bg-danger-600", removed: "bg-neutral-400" } as const;
const DONATION_COLORS = { available: "bg-brand-800", removed: "bg-neutral-400", expired: "bg-danger-600" } as const;
// Plans from small to large on one brand ramp, light to dark.
const PLAN_COLORS = ["bg-brand-300", "bg-brand-500", "bg-brand-700", "bg-brand-900"];

// Admin landing page: headline numbers, what needs attention, and one panel per area with its
// distribution, instead of a wall of equal cards.
function AdminDashboardPage() {
  const { t, i18n } = useTranslation();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    api
      .get("/admin/stats")
      .then((response) => setStats(response.data.stats))
      .catch((err) => {
        console.error(err);
        setError(true);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;

  // Shared formatters: a decimal comma in Bosnian even where the browser's Intl lacks "bs".
  const number = (value: number, digits = 0) => formatNumber(value, i18n.language, digits, 0);
  const money = (value: number) => formatPrice(value, i18n.language);
  const orderStatuses = t("orderStatus", { returnObjects: true }) as Record<string, string>;
  const productStatuses = t("productStatus", { returnObjects: true }) as Record<string, string>;
  const donationStatuses = t("donations.statuses", { returnObjects: true }) as Record<string, string>;
  const monthNames = t("dashboard.months", { returnObjects: true }) as string[];
  const viewAll = t("admin.dashboard.viewAll");

  const header = (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <PageHeader
        icon={ShieldCheck}
        title={t("admin.dashboard.title")}
        subtitle={t("admin.dashboard.subtitle")}
        className="min-w-0 flex-[1_1_420px]"
      />
      <Link to="/admin/users/new" className={BUTTON_PRIMARY}>
        <UserPlus className="h-[18px] w-[18px]" aria-hidden="true" />
        {t("admin.dashboard.newUser")}
      </Link>
    </div>
  );

  if (error || !stats) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 pb-16">
        {header}
        <LoadErrorState />
      </div>
    );
  }

  const { users, credits } = stats;
  const businesses = users.stores + users.restaurants;
  const month = formatCreditMonth(credits.period_start, monthNames);
  const sum = (values: Record<string, number>) => Object.values(values).reduce((total, value) => total + value, 0);
  const subscribedPercent = usagePercent(credits.active_subscriptions, businesses);
  const savedFood = formatSavedFood(stats.saved, t("dashboard.piecesShort"), i18n.language);

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16">
      {header}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard variant="kpi" icon={Store} label={t("admin.dashboard.kpiBusinesses")} value={number(businesses)}>
          <p className="text-[13px] text-neutral-600">
            {t("admin.dashboard.kpiBusinessesDetail", { stores: users.stores, restaurants: users.restaurants })}
          </p>
        </StatCard>
        <StatCard
          variant="kpi"
          icon={WalletCards}
          label={t("admin.dashboard.kpiSubscriptions", { month })}
          value={`${credits.active_subscriptions} / ${businesses}`}
          tone="success"
        >
          <div
            role="progressbar"
            aria-valuenow={Math.round(subscribedPercent)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t("admin.dashboard.kpiSubscriptions", { month })}
            className="mt-1 h-2 overflow-hidden rounded-full bg-neutral-100"
          >
            <div className="h-full rounded-full bg-brand-800" style={{ width: `${subscribedPercent}%` }} />
          </div>
          <p className="text-[13px] text-neutral-600">
            {t("admin.dashboard.kpiSubscriptionsDetail", { percent: Math.round(subscribedPercent) })}
          </p>
        </StatCard>
        <StatCard variant="kpi" icon={Coins} label={t("admin.dashboard.kpiCreditsUsed")} value={number(credits.credits_used)} tone="accent">
          <p className="text-[13px] text-neutral-600">{t("admin.dashboard.kpiCreditsUsedDetail", { month })}</p>
        </StatCard>
        {/* Same rules as the store card: the first non-zero unit is the number, the others are chips. */}
        <StatCard
          variant="kpi"
          icon={Leaf}
          label={t("admin.dashboard.kpiFoodSaved")}
          value={savedFood[0] ?? "0 kg"}
          units={savedFood.slice(1)}
          tone="success"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Only requests wait for the admin; anything else is handled from its list when needed. */}
        {credits.pending_requests > 0 && (
          <OverviewPanel title={t("admin.dashboard.attentionTitle")} icon={AlertTriangle}>
            <AttentionList
              items={[
                {
                  icon: Inbox,
                  text: t("admin.dashboard.attention.pendingRequests", { count: credits.pending_requests }),
                  to: "/admin/credit-requests?status=PENDING",
                },
              ]}
            />
          </OverviewPanel>
        )}

        <OverviewPanel
          title={t("admin.dashboard.creditsTitle")}
          subtitle={month}
          icon={WalletCards}
          link={{ to: "/admin/credits", label: viewAll }}
          className={credits.pending_requests > 0 ? "lg:col-span-2" : "lg:col-span-3"}
        >
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <DistributionBar
              label={t("admin.dashboard.subscriptionsByPlan")}
              totalLabel={t("admin.dashboard.subscriptionsTotal", { count: credits.active_subscriptions })}
              items={credits.by_plan.map((row, index) => ({
                label: row.plan,
                value: row.count,
                color: PLAN_COLORS[index] ?? "bg-brand-900",
              }))}
            />
            <dl className="space-y-2 text-sm">
              {(
                [
                  [t("admin.dashboard.autoRenew"), credits.auto_renew],
                  [t("admin.dashboard.nextMonthSubscriptions"), credits.next_month_subscriptions],
                  // Opens the credits list filtered to the businesses without a subscription.
                  [t("admin.dashboard.withoutSubscription"), credits.without_subscription, "/admin/credits?plan=none"],
                  [t("admin.dashboard.pendingCreditRequests"), credits.pending_requests],
                ] as [string, number, string?][]
              ).map(([label, value, to]) => (
                <div key={label} className="flex min-h-11 items-center justify-between gap-3 border-b border-neutral-100 last:border-0">
                  <dt className="text-neutral-600">
                    {to ? (
                      <Link
                        to={to}
                        className="inline-flex min-h-11 items-center rounded-sm font-semibold text-brand-800 hover:text-brand-900 hover:underline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
                      >
                        {label}
                      </Link>
                    ) : (
                      label
                    )}
                  </dt>
                  <dd className="font-bold tabular-nums text-neutral-900">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </OverviewPanel>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <OverviewPanel
          title={t("admin.dashboard.ordersSection")}
          icon={ReceiptText}
          link={{ to: "/admin/orders", label: viewAll }}
        >
          <DistributionBar
            label={t("admin.dashboard.ordersSection")}
            totalLabel={t("admin.dashboard.total", { count: sum(stats.orders) })}
            items={(Object.keys(ORDER_COLORS) as (keyof typeof ORDER_COLORS)[]).map((status) => ({
              label: orderStatuses[status] ?? status,
              value: stats.orders[status],
              color: ORDER_COLORS[status],
            }))}
          />
        </OverviewPanel>
        <OverviewPanel title={t("admin.dashboard.offersSection")} icon={Package} link={{ to: "/admin/products", label: viewAll }}>
          <DistributionBar
            label={t("admin.dashboard.offersSection")}
            totalLabel={t("admin.dashboard.total", { count: sum(stats.products) })}
            items={[
              { label: t("admin.dashboard.activeProducts"), value: stats.products.active, color: PRODUCT_COLORS.active },
              { label: productStatuses.Sold ?? "Sold", value: stats.products.sold, color: PRODUCT_COLORS.sold },
              { label: productStatuses.Expired ?? "Expired", value: stats.products.expired, color: PRODUCT_COLORS.expired },
              { label: productStatuses.Removed ?? "Removed", value: stats.products.removed, color: PRODUCT_COLORS.removed },
            ]}
          />
        </OverviewPanel>
        <OverviewPanel
          title={t("admin.dashboard.donationsSection")}
          icon={HeartHandshake}
          link={{ to: "/admin/donations", label: viewAll }}
        >
          <DistributionBar
            label={t("admin.dashboard.donationsSection")}
            totalLabel={t("admin.dashboard.total", { count: sum(stats.donations) })}
            items={[
              { label: donationStatuses.Available ?? "Active", value: stats.donations.available, color: DONATION_COLORS.available },
              { label: donationStatuses.Removed ?? "Removed", value: stats.donations.removed, color: DONATION_COLORS.removed },
              { label: donationStatuses.Expired ?? "Expired", value: stats.donations.expired, color: DONATION_COLORS.expired },
            ]}
          />
        </OverviewPanel>
      </div>

      <OverviewPanel title={t("admin.dashboard.impactSection")} subtitle={t("admin.dashboard.impactSubtitle")} icon={Leaf}>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          {[
            [t("admin.dashboard.savedKg"), number(stats.saved.kg, 1)],
            [t("admin.dashboard.savedL"), number(stats.saved.l, 1)],
            [t("admin.dashboard.savedPieces"), number(stats.saved.pieces)],
            [t("admin.dashboard.value"), money(stats.saved.value)],
            [t("admin.dashboard.savings"), money(stats.saved.savings)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-[13px] font-semibold text-neutral-600">{label}</dt>
              <dd className="mt-1 text-xl font-extrabold tracking-[-0.02em] text-neutral-900">{value}</dd>
            </div>
          ))}
        </dl>
      </OverviewPanel>
    </div>
  );
}

export default AdminDashboardPage;
