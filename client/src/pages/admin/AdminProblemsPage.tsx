import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { MessageSquareWarning, PencilLine, SearchX } from "lucide-react";
import { useFetch } from "../../hooks/useFetch.js";
import { useAdminPage, useKeepPageInRange } from "../../hooks/useAdminPage.js";
import PageHeader from "../../components/common/PageHeader.js";
import FilterBar, { type ActiveFilter } from "../../components/filters/FilterBar.js";
import FilterDrawer, { FilterPills } from "../../components/filters/FilterDrawer.js";
import EmptyCard from "../../components/common/EmptyCard.js";
import { ADMIN_TABLE } from "../../components/admin/adminTable.js";
import { ROW_BUTTON_SOFT, STATUS_PILL } from "../../components/common/buttonStyles.js";
import LoadErrorState from "../../components/product/LoadErrorState.js";
import LoadingSpinner from "../../components/LoadingSpinner.js";
import Pagination from "../../components/admin/Pagination.js";
import DataTable, { type DataColumn } from "../../components/common/DataTable.js";
import ProblemReplyModal from "../../components/admin/ProblemReplyModal.js";
import { ADMIN_PAGE_SIZE, formatDateTime } from "../../utils/admin.js";
import { formatOrderCode } from "../../utils/orders.js";
import { PROBLEM_STATUSES, PROBLEM_STATUS_STYLES } from "../../utils/problems.js";
import type { AdminOrderProblem } from "../../types/index.js";

// The restaurants' problem reports (GET /admin/problems), newest first: the order (linked to the
// admin's order page), both businesses, the reason, the text, the status and when it was reported.
// "Obradi" opens a modal to set the status and reply (PATCH /admin/problems/:id). For now the admin
// handles them; later the delivery service's customer support will.
const DRAWER_ID = "admin-problems-filters";

function AdminProblemsPage() {
  const { t } = useTranslation();
  const [status, setStatus] = useState("");
  const { page, offset, setPage } = useAdminPage();
  const [handling, setHandling] = useState<AdminOrderProblem | null>(null);
  const { data: problems, total, loading, error, refetch } = useFetch<AdminOrderProblem>("/admin/problems", "problems", {
    status,
    limit: ADMIN_PAGE_SIZE,
    offset,
  });
  useKeepPageInRange(page, total, setPage);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const changeStatus = (value: string) => {
    setStatus(value);
    setPage(1);
  };
  const activeFilters: ActiveFilter[] = status
    ? [
        {
          key: "status",
          label: t(`orders.problems.statuses.${status}`),
          removeLabel: t("listFilters.remove", { filter: t("admin.problems.columnStatus") }),
          onRemove: () => changeStatus(""),
        },
      ]
    : [];

  const statusPill = (problem: AdminOrderProblem) => (
    <span className={`${STATUS_PILL} ${PROBLEM_STATUS_STYLES[problem.status]}`}>
      {t(`orders.problems.statuses.${problem.status}`)}
    </span>
  );
  const answer = (problem: AdminOrderProblem) =>
    (problem.admin_reply || problem.resolved_at) && (
      <>
        {problem.admin_reply && <p className="mt-1 text-xs italic text-neutral-600">{problem.admin_reply}</p>}
        {problem.resolved_at && (
          <p className="mt-1 text-xs text-neutral-600">
            {t("admin.problems.resolvedBy", {
              email: problem.resolved_by_email ?? "–",
              time: formatDateTime(problem.resolved_at),
            })}
          </p>
        )}
      </>
    );
  const handleButton = (problem: AdminOrderProblem) => (
    <button type="button" onClick={() => setHandling(problem)} className={ROW_BUTTON_SOFT}>
      <PencilLine className="h-4 w-4" aria-hidden="true" />
      {t("admin.problems.handle")}
    </button>
  );

  const columns: DataColumn<AdminOrderProblem>[] = [
    {
      id: "order",
      header: t("admin.problems.columnOrder"),
      card: "title",
      cell: (problem) => (
        <>
          <Link to={`/admin/orders/${problem.order_id}`} className="font-mono font-bold text-brand-800 hover:text-brand-900 hover:underline">
            {formatOrderCode(problem.order_code)}
          </Link>
          <p className="text-xs text-neutral-600">{t(`admin.problems.method.${problem.fulfilment_method}`)}</p>
        </>
      ),
    },
    {
      id: "restaurant",
      header: t("admin.problems.columnRestaurant"),
      cell: (problem) => (
        <Link to={`/admin/users/${problem.restaurant_id}`} className="font-semibold text-brand-800 hover:text-brand-900 hover:underline">
          {problem.restaurant_name ?? problem.restaurant_email}
        </Link>
      ),
    },
    {
      id: "store",
      header: t("admin.problems.columnStore"),
      className: "hidden md:table-cell",
      cell: (problem) => (
        <Link to={`/admin/users/${problem.store_id}`} className="font-semibold text-brand-800 hover:text-brand-900 hover:underline">
          {problem.store_name ?? problem.store_email}
        </Link>
      ),
    },
    {
      id: "reason",
      header: t("admin.problems.columnReason"),
      cell: (problem) => <span className="font-medium text-neutral-800">{t(`orders.problems.reasons.${problem.reason}`)}</span>,
    },
    {
      id: "text",
      header: t("admin.problems.columnText"),
      cardStacked: true,
      cell: (problem) =>
        problem.text ? (
          <p className="max-w-xs whitespace-pre-line text-sm text-neutral-700">{problem.text}</p>
        ) : (
          <span className="text-sm text-neutral-500">{t("admin.problems.noText")}</span>
        ),
    },
    {
      id: "status",
      header: t("admin.problems.columnStatus"),
      card: "status",
      cell: (problem) => (
        <>
          {statusPill(problem)}
          {answer(problem)}
        </>
      ),
      cardCell: statusPill,
    },
    {
      id: "answer",
      header: t("admin.problems.reply"),
      cardOnly: true,
      cardStacked: true,
      cell: answer,
    },
    {
      id: "time",
      header: t("admin.problems.columnTime"),
      cellClassName: "whitespace-nowrap text-neutral-600 tabular-nums",
      cell: (problem) => formatDateTime(problem.created_at),
    },
    {
      id: "actions",
      header: "",
      card: "actions",
      cellClassName: "whitespace-nowrap text-right",
      cell: (problem) => handleButton(problem),
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16">
      <PageHeader
        icon={MessageSquareWarning}
        title={t("admin.problems.title")}
        subtitle={t("admin.problems.subtitle")}
        count={total === null ? undefined : t("admin.problems.count", { count: total })}
        className=""
      />

      <FilterBar
        activeFilters={activeFilters}
        onOpenFilters={() => setDrawerOpen(true)}
        filtersOpen={drawerOpen}
        drawerId={DRAWER_ID}
        onClear={() => changeStatus("")}
        canClear={Boolean(status)}
      />

      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <LoadErrorState />
      ) : problems.length === 0 ? (
        <EmptyCard
          icon={status ? SearchX : MessageSquareWarning}
          title={t(status ? "admin.problems.noResultsTitle" : "admin.problems.emptyTitle")}
          text={t(status ? "admin.problems.noResultsSubtitle" : "admin.problems.emptySubtitle")}
          action={status ? { label: t("filters.clear"), onClick: () => changeStatus("") } : undefined}
        />
      ) : (
        <>
          <DataTable
            {...ADMIN_TABLE}
            label={t("admin.problems.title")}
            rows={problems}
            rowKey={(problem) => problem.id}
            rowClassName={`${ADMIN_TABLE.rowClassName} align-top`}
            columns={columns}
          />
          <Pagination total={total ?? 0} limit={ADMIN_PAGE_SIZE} offset={offset} onChange={(next) => setPage(next / ADMIN_PAGE_SIZE + 1)} />
        </>
      )}

      {drawerOpen && (
        <FilterDrawer id={DRAWER_ID} onClose={() => setDrawerOpen(false)} onClear={() => changeStatus("")} canClear={Boolean(status)}>
          <FilterPills
            label={t("admin.problems.columnStatus")}
            options={[
              { value: "", label: t("admin.problems.allStatuses") },
              ...PROBLEM_STATUSES.map((value) => ({ value, label: t(`orders.problems.statuses.${value}`) })),
            ]}
            value={status}
            onChange={changeStatus}
          />
        </FilterDrawer>
      )}

      {handling && <ProblemReplyModal problem={handling} onClose={() => setHandling(null)} onDone={refetch} />}
    </div>
  );
}

export default AdminProblemsPage;
