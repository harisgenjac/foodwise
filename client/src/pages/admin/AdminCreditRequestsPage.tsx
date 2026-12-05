import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Inbox, SearchX, X } from "lucide-react";
import { useFetch } from "../../hooks/useFetch.js";
import { useAdminPage, useKeepPageInRange } from "../../hooks/useAdminPage.js";
import PageHeader from "../../components/common/PageHeader.js";
import FilterBar, { type ActiveFilter } from "../../components/filters/FilterBar.js";
import FilterDrawer, { FilterPills } from "../../components/filters/FilterDrawer.js";
import EmptyCard from "../../components/common/EmptyCard.js";
import { ADMIN_TABLE } from "../../components/admin/adminTable.js";
import { STATUS_PILL } from "../../components/common/buttonStyles.js";
import LoadErrorState from "../../components/product/LoadErrorState.js";
import LoadingSpinner from "../../components/LoadingSpinner.js";
import Pagination from "../../components/admin/Pagination.js";
import DataTable, { type DataColumn } from "../../components/common/DataTable.js";
import CreditRequestDecisionModal, {
  CreditRequestDecisionButtons,
  type CreditRequestAction,
} from "../../components/admin/CreditRequestDecisionModal.js";
import { ADMIN_PAGE_SIZE, formatDateTime } from "../../utils/admin.js";
import {
  CREDIT_REQUEST_STATUS_STYLES,
  creditRequestSender,
  creditRequestUser,
  describeCreditRequest,
  formatCreditMonth,
} from "../../utils/credits.js";
import type { AdminCreditRequest } from "../../types/index.js";
import { formatPrice } from "../../utils/format.js";

const DRAWER_ID = "admin-credit-requests-filters";

type Decision = { request: AdminCreditRequest; action: CreditRequestAction };

// Subscription and top-up requests, pending first. Payment is offline, so the admin approves a
// request once it is paid (or rejects it), with an internal note the user never sees.
function AdminCreditRequestsPage() {
  const { t } = useTranslation();
  // Set when coming from the credits overview (a user's pending requests).
  const [searchParams, setSearchParams] = useSearchParams();
  const userId = searchParams.get("user_id") ?? "";
  const [type, setType] = useState("");
  // The overview links here with ?status=PENDING.
  const [status, setStatus] = useState(searchParams.get("status") ?? "");
  const { page, offset, setPage } = useAdminPage();
  const [decision, setDecision] = useState<Decision | null>(null);
  const { data: requests, total, loading, error, refetch } = useFetch<AdminCreditRequest>(
    "/admin/credits/requests",
    "requests",
    { type, status, user_id: userId, limit: ADMIN_PAGE_SIZE, offset },
  );
  useKeepPageInRange(page, total, setPage);
  const requestTypes = t("credits.requestTypes", { returnObjects: true }) as Record<string, string>;
  const requestStatuses = t("credits.requestStatuses", { returnObjects: true }) as Record<string, string>;
  const monthNames = t("dashboard.months", { returnObjects: true }) as string[];
  const hasActiveFilters = Boolean(type || status);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const filter = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPage(1);
  };
  const clearFilters = () => {
    setType("");
    setStatus("");
    setPage(1);
  };
  const activeFilters: ActiveFilter[] = [];
  if (type) {
    activeFilters.push({
      key: "type",
      label: requestTypes[type] ?? type,
      removeLabel: t("listFilters.remove", { filter: t("admin.creditRequests.columnRequest") }),
      onRemove: () => filter(setType)(""),
    });
  }
  if (status) {
    activeFilters.push({
      key: "status",
      label: requestStatuses[status] ?? status,
      removeLabel: t("listFilters.remove", { filter: t("admin.creditRequests.columnStatus") }),
      onRemove: () => filter(setStatus)(""),
    });
  }

  const statusPill = (request: AdminCreditRequest) => (
    <span className={`${STATUS_PILL} ${CREDIT_REQUEST_STATUS_STYLES[request.status]}`}>
      {requestStatuses[request.status] || request.status}
    </span>
  );
  const review = (request: AdminCreditRequest) =>
    (request.reviewed_at || request.admin_note) && (
      <>
        {request.reviewed_at && (
          <p className="mt-1 text-xs text-neutral-600">
            {request.reviewed_by_email} · {formatDateTime(request.reviewed_at)}
          </p>
        )}
        {request.admin_note && <p className="mt-1 text-xs italic text-neutral-600">{request.admin_note}</p>}
      </>
    );
  const columns: DataColumn<AdminCreditRequest>[] = [
    {
      id: "user",
      header: t("admin.creditRequests.columnUser"),
      card: "title",
      cell: (request) => (
        <>
          <Link to={`/admin/users/${request.user_id}`} className="font-bold text-brand-800 hover:text-brand-900 hover:underline">
            {creditRequestUser(request)}
          </Link>
          {creditRequestSender(request, t) && (
            <p className="text-xs font-semibold text-brand-800">{creditRequestSender(request, t)}</p>
          )}
          <p className="text-xs text-neutral-600 tabular-nums">{formatDateTime(request.created_at)}</p>
        </>
      ),
    },
    {
      id: "request",
      header: t("admin.creditRequests.columnRequest"),
      cell: (request) => (
        <>
          <p className="font-semibold text-neutral-800">{requestTypes[request.request_type]}</p>
          <p className="text-xs text-neutral-600">
            {describeCreditRequest(request, t)} · {formatPrice(request.price)}
          </p>
          {(request.auto_renew || request.source === "AUTO_RENEW") && (
            <span className={`${STATUS_PILL} mt-1 bg-info-50 text-info-700`}>
              {t(request.source === "AUTO_RENEW" ? "admin.creditRequests.renewal" : "admin.creditRequests.autoRenew")}
            </span>
          )}
        </>
      ),
    },
    {
      id: "month",
      header: t("admin.creditRequests.columnMonth"),
      className: "hidden md:table-cell",
      cellClassName: "whitespace-nowrap text-neutral-600",
      cell: (request) => formatCreditMonth(request.period_month, monthNames),
    },
    {
      id: "status",
      header: t("admin.creditRequests.columnStatus"),
      card: "status",
      cell: (request) => (
        <>
          {statusPill(request)}
          {review(request)}
        </>
      ),
      cardCell: statusPill,
    },
    {
      id: "reviewed",
      header: t("admin.creditRequests.reviewed"),
      cardOnly: true,
      cell: review,
    },
    {
      id: "actions",
      header: "",
      card: "actions",
      cellClassName: "whitespace-nowrap text-right",
      cell: (request) =>
        request.status === "PENDING" && (
          <CreditRequestDecisionButtons onDecide={(action) => setDecision({ request, action })} />
        ),
      cardCell: (request) =>
        request.status === "PENDING" && (
          <CreditRequestDecisionButtons card onDecide={(action) => setDecision({ request, action })} />
        ),
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <PageHeader
        icon={Inbox}
        title={t("admin.creditRequests.title")}
        subtitle={t("admin.creditRequests.subtitle")}
        count={total === null ? undefined : t("admin.creditRequests.count", { count: total })}
        className=""
      />

      {userId && (
        <p className="flex items-center justify-between gap-3 rounded-2xl border border-brand-100 bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-800">
          {t("admin.creditRequests.filteredByUser")}
          <button
            type="button"
            onClick={() => {
              setSearchParams({});
            }}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-full px-3 font-bold hover:bg-brand-100 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            {t("admin.creditRequests.showAll")}
          </button>
        </p>
      )}

      <FilterBar
        activeFilters={activeFilters}
        onOpenFilters={() => setDrawerOpen(true)}
        filtersOpen={drawerOpen}
        drawerId={DRAWER_ID}
        onClear={clearFilters}
        canClear={hasActiveFilters}
      />

      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <LoadErrorState />
      ) : requests.length === 0 ? (
        <EmptyCard
          icon={hasActiveFilters || userId ? SearchX : Inbox}
          title={t(hasActiveFilters || userId ? "admin.creditRequests.noResultsTitle" : "admin.creditRequests.emptyTitle")}
          text={t(hasActiveFilters || userId ? "admin.creditRequests.noResultsSubtitle" : "admin.creditRequests.emptySubtitle")}
          action={hasActiveFilters ? { label: t("filters.clear"), onClick: clearFilters } : undefined}
        />
      ) : (
        <>
          <DataTable
            {...ADMIN_TABLE}
            label={t("admin.creditRequests.title")}
            rows={requests}
            rowKey={(request) => request.id}
            rowClassName={`${ADMIN_TABLE.rowClassName} align-top`}
            columns={columns}
          />
          <Pagination total={total ?? 0} limit={ADMIN_PAGE_SIZE} offset={offset} onChange={(next) => setPage(next / ADMIN_PAGE_SIZE + 1)} />
        </>
      )}

      {drawerOpen && (
        <FilterDrawer id={DRAWER_ID} onClose={() => setDrawerOpen(false)} onClear={clearFilters} canClear={hasActiveFilters}>
          <FilterPills
            label={t("admin.creditRequests.columnRequest")}
            options={[
              { value: "", label: t("admin.creditRequests.allTypes") },
              ...Object.entries(requestTypes).map(([value, label]) => ({ value, label })),
            ]}
            value={type}
            onChange={filter(setType)}
          />
          <FilterPills
            label={t("admin.creditRequests.columnStatus")}
            options={[
              { value: "", label: t("admin.creditRequests.allStatuses") },
              ...Object.entries(requestStatuses).map(([value, label]) => ({ value, label })),
            ]}
            value={status}
            onChange={filter(setStatus)}
          />
        </FilterDrawer>
      )}

      {decision && (
        <CreditRequestDecisionModal
          request={decision.request}
          action={decision.action}
          onClose={() => setDecision(null)}
          onDone={refetch}
        />
      )}
    </div>
  );
}

export default AdminCreditRequestsPage;
