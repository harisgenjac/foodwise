import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import {
  CalendarDays,
  Check,
  CircleCheck,
  Clock,
  Eye,
  FileText,
  Hourglass,
  KeyRound,
  Leaf,
  Mail,
  MapPin,
  Package,
  PencilLine,
  Phone,
  Power,
  ReceiptText,
  SearchX,
  Send,
  Store,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import api, { apiErrorMessage } from "../../api/axios.js";
import LoadingSpinner from "../../components/LoadingSpinner.js";
import Breadcrumbs, { BreadcrumbPlaceholder } from "../../components/Breadcrumbs.js";
import EmptyState from "../../components/product/EmptyState.js";
import EmptyCard from "../../components/common/EmptyCard.js";
import LoadErrorState from "../../components/product/LoadErrorState.js";
import StatCard from "../../components/dashboard/StatCard.js";
import MyProductCard from "../../components/myProducts/MyProductCard.js";
import OrderCard from "../../components/order/OrderCard.js";
import ConfirmModal from "../../components/common/ConfirmModal.js";
import TipButton from "../../components/common/TipButton.js";
import Tabs from "../../components/common/Tabs.js";
import SetPasswordModal from "../../components/admin/SetPasswordModal.js";
import EditBranchModal from "../../components/company/EditBranchModal.js";
import BranchCreditsCard from "../../components/company/BranchCreditsCard.js";
import CompanyHero from "../../components/company/CompanyHero.js";
import BranchAvatar from "../../components/company/BranchAvatar.js";
import BranchStatusPill from "../../components/company/BranchStatusPill.js";
import { ProfileSection } from "../../components/businessProfile/ui.js";
import FilterBar, { type ActiveFilter } from "../../components/filters/FilterBar.js";
import FilterDrawer, { FilterPills } from "../../components/filters/FilterDrawer.js";
import { CARD, FOCUS_RING } from "../../components/form/cardFormStyles.js";
import LoadMore from "../../components/LoadMore.js";
import { useFetch } from "../../hooks/useFetch.js";
import { usePagedLimit } from "../../hooks/usePagedLimit.js";
import { CARD_PAGE_SIZE } from "../../utils/pagination.js";
import { formatSavedFood } from "../../utils/savedFood.js";
import { formatDateTime } from "../../utils/admin.js";
import { hoursText } from "../../utils/schedule.js";
import DemoLockButton from "../../components/common/DemoLockButton.js";
import { isProtectedDemoAccount, useAppConfig } from "../../hooks/useAppConfig.js";
import type { BranchDetails, Order, Product } from "../../types/index.js";

type Dialog = "edit" | "password" | "invitation" | "deactivate" | "reactivate" | null;
type Tab = "products" | "orders";

const PRODUCT_STATUSES = ["Available", "Sold", "Expired"];
const ORDER_STATUSES = ["Pending", "Confirmed", "InDelivery", "Completed", "Rejected", "Cancelled"];
const TABS_ID = "branch-activity";

// The hero's outlined buttons on the dark green.
const GHOST_BUTTON = `inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-white/40 px-4 text-sm font-bold text-white transition-colors hover:bg-white/10 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-lime`;

// The branch's products or orders, read-only (the branch itself handles them): the FilterBar (name
// search, "Filteri" with the status, "Očisti", the chips), the cards and "Prikaži još".
function BranchActivity({ branchId, tab }: { branchId: number; tab: Tab }) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [status, setStatus] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isProducts = tab === "products";
  const filters = { name, status };
  const { limit, loadMore } = usePagedLimit(CARD_PAGE_SIZE, JSON.stringify(filters));
  // The page remounts this component per tab, so `tab` never changes within one instance.
  const list = useFetch<Product | Order>(`/company/branches/${branchId}/${tab}`, tab, { ...filters, limit });
  const statuses = isProducts ? PRODUCT_STATUSES : ORDER_STATUSES;
  const labels = t(isProducts ? "productStatus" : "orderStatus", { returnObjects: true }) as Record<string, string>;
  const drawerId = `${TABS_ID}-${tab}-filters`;

  const clearFilters = () => {
    setName("");
    setStatus("");
  };
  const activeFilters: ActiveFilter[] = status
    ? [
        {
          key: "status",
          label: `${t("company.branchDetails.statusFilter")}: ${labels[status] ?? status}`,
          removeLabel: t("listFilters.remove", { filter: t("company.branchDetails.statusFilter") }),
          onRemove: () => setStatus(""),
        },
      ]
    : [];
  const canClear = name.trim() !== "" || activeFilters.length > 0;

  return (
    <div className="flex flex-col gap-5">
      <FilterBar
        search={name}
        onSearchChange={setName}
        searchPlaceholder={t(isProducts ? "company.branchDetails.searchProducts" : "company.branchDetails.searchOrders")}
        activeFilters={activeFilters}
        onOpenFilters={() => setDrawerOpen(true)}
        filtersOpen={drawerOpen}
        drawerId={drawerId}
        onClear={clearFilters}
        canClear={canClear}
      />
      {list.loading ? (
        <LoadingSpinner />
      ) : list.error ? (
        <LoadErrorState />
      ) : list.data.length === 0 ? (
        <EmptyCard
          testId="branch-activity-empty"
          icon={canClear ? SearchX : isProducts ? Package : ReceiptText}
          title={t(isProducts ? "company.branchDetails.noProducts" : "company.branchDetails.noOrders")}
          text={t("company.branchDetails.readOnly")}
          {...(canClear && { action: { label: t("filters.clear"), onClick: clearFilters } })}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {isProducts
              ? (list.data as Product[]).map((product) => <MyProductCard key={product.id} product={product} readOnly />)
              : (list.data as Order[]).map((order) => (
                  // No details link: the order page belongs to the branch and the restaurant.
                  <OrderCard key={order.id} order={order} partyLabel={t("orders.buyer")} actions={<></>} viewer="STORE" />
                ))}
          </div>
          <LoadMore pill shown={list.data.length} total={list.total ?? list.data.length} fetching={list.fetching} onLoadMore={loadMore} />
        </>
      )}
      {drawerOpen && (
        <FilterDrawer id={drawerId} onClose={() => setDrawerOpen(false)} onClear={clearFilters} canClear={canClear}>
          <FilterPills
            label={t("company.branchDetails.statusFilter")}
            options={[
              { value: "", label: t("company.branches.allStatuses") },
              ...statuses.map((code) => ({ value: code, label: labels[code] ?? code })),
            ]}
            value={status}
            onChange={setStatus}
          />
        </FilterDrawer>
      )}
    </div>
  );
}

// One item of "Detalji": the icon on a white circle, the label and the value, in a grey box.
function InfoItem({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    // Only <dt> and <dd> may sit in a <dl>'s <div>, so the icon is part of the <dt>.
    <div className="relative flex min-h-16 flex-col justify-center rounded-[14px] bg-[#FAFAF7] py-3 pr-4 pl-[68px]">
      <dt className="text-xs font-medium text-neutral-600">
        <span className="absolute top-1/2 left-4 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white text-neutral-700">
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
        </span>
        {label}
      </dt>
      <dd className="text-[15px] font-bold break-words">{value}</dd>
    </div>
  );
}

// A branch as its headquarters sees it (design/company/company-branch-details.html): the dark green
// hero (status pills, the read-only note, Uredi podatke / Postavi novu lozinku / Pošalji ponovo
// pozivnicu, and the round power button that opens the deactivate confirmation), this month's four
// numbers, "Detalji" and "Krediti i paket" (collapsible, closed at first), the read-only products and
// orders, and deactivating or reactivating the branch at the bottom.
function CompanyBranchDetailsPage() {
  const { id } = useParams();
  const { t, i18n } = useTranslation();
  const config = useAppConfig();
  const [details, setDetails] = useState<BranchDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("products");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [productCount, setProductCount] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await api.get(`/company/branches/${id}`);
      setDetails({ branch: response.data.branch, stats: response.data.stats });
    } catch (err) {
      console.error(err);
      setDetails(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // The Proizvodi tab's count: every product of the branch, whatever the list's filters.
  useEffect(() => {
    api
      .get(`/company/branches/${id}/products`, { params: { limit: 1 } })
      .then((response) => setProductCount(typeof response.data?.total === "number" ? response.data.total : null))
      .catch((err) => console.error("Error counting branch products:", err));
  }, [id]);

  const closeDialog = () => setDialog(null);

  // One action at a time; the server's message (or refusal) is a toast, then a reload. An action
  // that emails the branch says on the demo site that no email went out.
  const run = async (request: () => Promise<{ data: { message: string } }>, sendsEmail = false) => {
    if (busy) return;
    setBusy(true);
    try {
      const response = await request();
      toast.success(
        sendsEmail && config.demoMode ? `${response.data.message} ${t("demo.noEmail")}` : response.data.message,
      );
      closeDialog();
      await load();
    } catch (err) {
      toast.error(apiErrorMessage(err) || t("admin.common.actionError"));
    } finally {
      setBusy(false);
    }
  };

  const section = { label: t("sidebar.companyBranches"), to: "/company/branches" };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1136px] pb-16">
        <Breadcrumbs items={[section, { label: <BreadcrumbPlaceholder /> }]} />
        <LoadingSpinner />
      </div>
    );
  }

  if (!details) {
    return (
      <div className="mx-auto max-w-[1136px] space-y-6 pb-16">
        <Breadcrumbs items={[section]} />
        <EmptyState
          icon={Store}
          title={t("company.branchDetails.notFoundTitle")}
          subtitle={t("company.branchDetails.notFoundSubtitle")}
          action={{ to: "/company/branches", label: t("company.branchDetails.back") }}
        />
      </div>
    );
  }

  const { branch, stats } = details;
  const isDeactivated = branch.status === "deactivated";
  // The staff have not opened their invitation (or used a temporary password) yet; a new link is
  // only possible for an active branch (a blocked or deactivated login cannot use it).
  const neverLoggedIn = !branch.last_login_at;
  const canResendInvitation = neverLoggedIn && branch.status === "active";
  // A seeded demo branch on the demo site keeps its login and stays active (the server refuses it too).
  const demoLocked = isProtectedDemoAccount(config, branch.email);
  const savedUnits = formatSavedFood(stats.saved_this_month, t("dashboard.piecesShort"), i18n.language);
  const staffName = `${branch.first_name ?? ""} ${branch.last_name ?? ""}`.trim();
  const tabs = [
    { key: "products" as const, label: t("company.branchDetails.productsTab"), ...(productCount !== null && { count: productCount }) },
    { key: "orders" as const, label: t("company.branchDetails.ordersTab") },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1136px] flex-col gap-6 pb-16 font-jakarta text-neutral-900">
      <Breadcrumbs items={[section, { label: branch.business_name }]} />

      <CompanyHero
        testId="branch-hero"
        avatar={
          <BranchAvatar
            id={branch.id}
            name={branch.business_name}
            logoUrl={branch.logo_url}
            className="h-[72px] w-[72px] shrink-0 rounded-[18px] text-[26px]"
          />
        }
        eyebrow={
          <div className="flex flex-wrap gap-1.5">
            <BranchStatusPill status={branch.status} />
            {neverLoggedIn && (
              <span className="inline-flex h-[26px] items-center rounded-full border border-white/40 px-2.5 text-xs font-bold text-white">
                {t("company.branchDetails.neverLoggedIn")}
              </span>
            )}
          </div>
        }
        title={branch.business_name}
        subtitle={
          <p className="flex items-start gap-2">
            <Eye className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
            {t("company.branchDetails.readOnly")}
          </p>
        }
        aside={
          !isDeactivated && (
            <TipButton
              label={t("company.branchDetails.deactivateBranch")}
              {...(demoLocked && { tip: t("demo.notAvailable"), "aria-disabled": true })}
              onClick={() => !demoLocked && setDialog("deactivate")}
              data-testid="hero-deactivate"
              className={`flex h-12 w-12 items-center justify-center self-start rounded-full border border-danger-300/70 text-danger-200 transition-colors focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-lime ${
                demoLocked ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-danger-500/15"
              }`}
            >
              <Power className="h-5 w-5" aria-hidden="true" />
            </TipButton>
          )
        }
      >
        <div className="flex flex-wrap gap-2.5">
          <button type="button" onClick={() => setDialog("edit")} className={GHOST_BUTTON}>
            <PencilLine className="h-4 w-4" aria-hidden="true" />
            {t("company.branchDetails.edit")}
          </button>
          <DemoLockButton locked={demoLocked} onClick={() => setDialog("password")} className={GHOST_BUTTON}>
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            {t("company.branchDetails.setPassword")}
          </DemoLockButton>
          {canResendInvitation && (
            <DemoLockButton locked={demoLocked} onClick={() => setDialog("invitation")} className={GHOST_BUTTON}>
              <Send className="h-4 w-4" aria-hidden="true" />
              {t("company.branchDetails.resendInvitation")}
            </DemoLockButton>
          )}
        </div>
      </CompanyHero>

      <section aria-labelledby="branch-month" className="flex flex-col gap-3">
        <h2 id="branch-month" className="text-lg font-extrabold">
          {t("company.branchDetails.statsSection")}
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard variant="kpi" icon={Package} label={t("company.branchDetails.activeProducts")} value={stats.active_products} tone="success" />
          <StatCard variant="kpi" icon={Hourglass} label={t("company.branchDetails.pendingOrders")} value={stats.pending_orders} tone="warning" />
          <StatCard
            variant="kpi"
            icon={Check}
            label={t("company.branchDetails.completedThisMonth")}
            value={stats.completed_this_month}
            tone="success"
          />
          <StatCard
            variant="kpi"
            icon={Leaf}
            label={t("company.branchDetails.savedThisMonth")}
            value={savedUnits[0] ?? "0 kg"}
            units={savedUnits.slice(1)}
            tone="success"
          />
        </div>
      </section>

      <ProfileSection
        id="branch-details"
        icon={FileText}
        title={t("company.branchDetails.detailsTitle")}
        description={t("company.branchDetails.detailsSubtitle")}
        open={detailsOpen}
        onToggle={() => setDetailsOpen((current) => !current)}
      >
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <InfoItem icon={MapPin} label={t("user.address")} value={[branch.address, branch.city].filter(Boolean).join(", ") || "—"} />
          <InfoItem icon={Phone} label={t("user.phone")} value={branch.phone || "—"} />
          <InfoItem icon={Mail} label={t("company.branchDetails.login")} value={branch.email} />
          <InfoItem icon={Clock} label={t("user.workingHours")} value={hoursText(branch.opening_schedule, t) || "—"} />
          <InfoItem icon={UsersRound} label={t("company.branchDetails.staff")} value={staffName || t("company.branchDetails.staffNotSet")} />
          <InfoItem icon={CalendarDays} label={t("company.branchDetails.created")} value={formatDateTime(branch.created_at)} />
        </dl>
      </ProfileSection>

      <BranchCreditsCard key={branch.status} branchId={branch.id} branchName={branch.business_name} deactivated={isDeactivated} />

      <section className="flex flex-col gap-5" aria-label={t("company.branchDetails.activityLabel")}>
        <Tabs tabs={tabs} active={tab} onChange={setTab} label={t("company.branchDetails.activityLabel")} idPrefix={TABS_ID} />
        {/* A new instance per tab, so the filters and paging start fresh. */}
        <div role="tabpanel" id={`${TABS_ID}-panel-${tab}`} aria-labelledby={`${TABS_ID}-tab-${tab}`}>
          <BranchActivity key={tab} branchId={branch.id} tab={tab} />
        </div>
      </section>

      <section
        aria-labelledby="branch-status-title"
        data-testid="branch-status-card"
        className={`${CARD} flex flex-col gap-4 p-5 sm:p-6 ${isDeactivated ? "" : "border-danger-200"}`}
      >
        <h2 id="branch-status-title" className="flex items-center gap-3 text-lg font-extrabold">
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              isDeactivated ? "bg-brand-50 text-brand-800" : "bg-danger-50 text-danger-700"
            }`}
          >
            <Power className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </span>
          {isDeactivated ? t("company.branchDetails.reactivateTitle") : t("company.branchDetails.deactivateTitle")}
        </h2>
        {isDeactivated ? (
          <>
            <div className="flex flex-col gap-1 text-sm text-neutral-700">
              <p>
                {t("company.branchDetails.deactivatedSince", {
                  date: branch.deactivated_at ? formatDateTime(branch.deactivated_at) : "",
                  by: branch.deactivated_by_email ?? "—",
                })}
              </p>
              <p>{t("company.branchDetails.reactivateText")}</p>
            </div>
            <button
              type="button"
              onClick={() => setDialog("reactivate")}
              className={`inline-flex h-11 w-fit cursor-pointer items-center gap-2 rounded-full bg-brand-800 px-5 text-sm font-bold text-white transition-colors hover:bg-brand-900 ${FOCUS_RING}`}
            >
              <CircleCheck className="h-4 w-4" aria-hidden="true" />
              {t("company.branchDetails.reactivate")}
            </button>
          </>
        ) : (
          <>
            <ul className="list-disc space-y-1 pl-5 text-sm text-neutral-700">
              <li>{t("company.branchDetails.deactivateHidden")}</li>
              <li>{t("company.branchDetails.deactivatePending")}</li>
              <li>{t("company.branchDetails.deactivateConfirmed")}</li>
              <li>{t("company.branchDetails.deactivateLogin")}</li>
              <li>{t("company.branchDetails.deactivateCredits")}</li>
            </ul>
            <DemoLockButton
              locked={demoLocked}
              onClick={() => setDialog("deactivate")}
              data-testid="deactivate-branch"
              className={`inline-flex h-11 w-fit cursor-pointer items-center gap-2 rounded-full border border-danger-300 bg-white px-5 text-sm font-bold text-danger-700 transition-colors hover:bg-danger-50 ${FOCUS_RING}`}
            >
              <Power className="h-4 w-4" aria-hidden="true" />
              {t("company.branchDetails.deactivateBranch")}
            </DemoLockButton>
          </>
        )}
      </section>

      {dialog === "edit" && (
        <EditBranchModal
          branch={branch}
          onClose={closeDialog}
          onSaved={() => {
            closeDialog();
            load();
          }}
        />
      )}

      {dialog === "password" && (
        <SetPasswordModal
          name={branch.business_name}
          busy={busy}
          onConfirm={(password) => run(() => api.patch(`/company/branches/${branch.id}/password`, { password }))}
          onClose={closeDialog}
        />
      )}

      {dialog === "invitation" && (
        <ConfirmModal
          variant="success"
          icon={Send}
          title={t("company.branchDetails.resendInvitationTitle")}
          message={t("company.branchDetails.resendInvitationText", { email: branch.email })}
          confirmLabel={t("company.branchDetails.confirmSend")}
          cancelLabel={t("admin.common.cancel")}
          busy={busy}
          onConfirm={() => run(() => api.post(`/company/branches/${branch.id}/invitation`), true)}
          onClose={closeDialog}
        />
      )}

      {dialog === "deactivate" && (
        <ConfirmModal
          variant="danger"
          icon={Power}
          title={t("company.branchDetails.deactivateConfirmTitle")}
          message={t("company.branchDetails.deactivateConfirmText", { name: branch.business_name })}
          confirmLabel={t("company.branchDetails.deactivate")}
          cancelLabel={t("admin.common.cancel")}
          busy={busy}
          onConfirm={() => run(() => api.post(`/company/branches/${branch.id}/deactivate`))}
          onClose={closeDialog}
        />
      )}

      {dialog === "reactivate" && (
        <ConfirmModal
          variant="success"
          icon={CircleCheck}
          title={t("company.branchDetails.reactivateConfirmTitle")}
          message={t("company.branchDetails.reactivateConfirmText", { name: branch.business_name })}
          confirmLabel={t("company.branchDetails.reactivate")}
          cancelLabel={t("admin.common.cancel")}
          busy={busy}
          onConfirm={() => run(() => api.post(`/company/branches/${branch.id}/reactivate`))}
          onClose={closeDialog}
        />
      )}
    </div>
  );
}

export default CompanyBranchDetailsPage;
