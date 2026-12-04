import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Inbox, ListFilter, Tags, X } from "lucide-react";
import { useFetch } from "../../hooks/useFetch.js";
import { useAdminPage, useKeepPageInRange } from "../../hooks/useAdminPage.js";
import ProductPageHeader from "../../components/product/ProductPageHeader.js";
import FilterBar, { FilterField } from "../../components/product/FilterBar.js";
import { inputStyle } from "../../components/form/FormField.js";
import EmptyState from "../../components/product/EmptyState.js";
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

  const statusPill = (request: AdminCreditRequest) => (
    <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${CREDIT_REQUEST_STATUS_STYLES[request.status]}`}>
      {requestStatuses[request.status] || request.status}
    </span>
  );
  const review = (request: AdminCreditRequest) =>
    (request.reviewed_at || request.admin_note) && (
      <>
        {request.reviewed_at && (
          <p className="mt-1 text-xs text-neutral-500">
            {request.reviewed_by_email} · {formatDateTime(request.reviewed_at)}
          </p>
        )}
        {request.admin_note && <p className="mt-1 text-xs italic text-neutral-500">{request.admin_note}</p>}
      </>
    );
  const columns: DataColumn<AdminCreditRequest>[] = [
    {
      id: "user",
      header: t("admin.creditRequests.columnUser"),
      card: "title",
      cell: (request) => (
        <>
          <Link to={`/admin/users/${request.user_id}`} className="font-medium text-neutral-900 hover:text-brand-900">
            {creditRequestUser(request)}
          </Link>
          {creditRequestSender(request, t) && (
            <p className="text-xs font-medium text-brand-800">{creditRequestSender(request, t)}</p>
          )}
          <p className="text-xs text-neutral-500">{formatDateTime(request.created_at)}</p>
        </>
      ),
    },
    {
      id: "request",
      header: t("admin.creditRequests.columnRequest"),
      cell: (request) => (
        <>
          <p className="font-medium text-neutral-800">{requestTypes[request.request_type]}</p>
          <p className="text-xs text-neutral-500">
            {describeCreditRequest(request, t)} · {formatPrice(request.price)}
          </p>
          {(request.auto_renew || request.source === "AUTO_RENEW") && (
            <span className="mt-1 inline-flex rounded-full bg-info-50 px-2 py-0.5 text-xs font-semibold text-info-700">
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
      <ProductPageHeader
        title={t("admin.creditRequests.title")}
        subtitle={t("admin.creditRequests.subtitle")}
        icon={Inbox}
        count={total === null ? undefined : t("admin.creditRequests.count", { count: total })}
      />

      {userId && (
        <p className="flex items-center justify-between gap-3 rounded-xl border border-brand-100 bg-brand-50/60 px-4 py-2 text-sm text-brand-800">
          {t("admin.creditRequests.filteredByUser")}
          <button
            type="button"
            onClick={() => {
              setSearchParams({});
            }}
            className="inline-flex cursor-pointer items-center gap-1 font-medium hover:underline"
          >
            <X className="h-4 w-4" />
            {t("admin.creditRequests.showAll")}
          </button>
        </p>
      )}

      <FilterBar
        hasActiveFilters={hasActiveFilters}
        activeCount={[type, status].filter(Boolean).length}
        resultCount={total ?? undefined}
        onClear={() => {
          setType("");
          setStatus("");
          setPage(1);
        }}
        columns={3}
      >
        <FilterField icon={Tags}>
          <select
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
            aria-label={t("admin.creditRequests.columnRequest")}
            className={inputStyle}
          >
            <option value="">{t("admin.creditRequests.allTypes")}</option>
            {Object.entries(requestTypes).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </FilterField>
        <FilterField icon={ListFilter}>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            aria-label={t("admin.creditRequests.columnStatus")}
            className={inputStyle}
          >
            <option value="">{t("admin.creditRequests.allStatuses")}</option>
            {Object.entries(requestStatuses).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </FilterField>
      </FilterBar>

      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <LoadErrorState />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={t(hasActiveFilters || userId ? "admin.creditRequests.noResultsTitle" : "admin.creditRequests.emptyTitle")}
          subtitle={t(hasActiveFilters || userId ? "admin.creditRequests.noResultsSubtitle" : "admin.creditRequests.emptySubtitle")}
        />
      ) : (
        <>
          <DataTable
            label={t("admin.creditRequests.title")}
            rows={requests}
            rowKey={(request) => request.id}
            rowClassName="align-top"
            columns={columns}
          />
          <Pagination total={total ?? 0} limit={ADMIN_PAGE_SIZE} offset={offset} onChange={(next) => setPage(next / ADMIN_PAGE_SIZE + 1)} />
        </>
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
