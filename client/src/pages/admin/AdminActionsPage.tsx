import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronDown, ClipboardList, ListFilter, SearchX } from "lucide-react";
import { useFetch } from "../../hooks/useFetch.js";
import { useAdminPage, useKeepPageInRange } from "../../hooks/useAdminPage.js";
import PageHeader from "../../components/common/PageHeader.js";
import FilterBar, { type ActiveFilter } from "../../components/filters/FilterBar.js";
import FilterDrawer, { FilterField } from "../../components/filters/FilterDrawer.js";
import { FILTER_SELECT_CLASS } from "../../components/filters/SortField.js";
import EmptyCard from "../../components/common/EmptyCard.js";
import { ADMIN_TABLE } from "../../components/admin/adminTable.js";
import { STATUS_PILL } from "../../components/common/buttonStyles.js";
import LoadErrorState from "../../components/product/LoadErrorState.js";
import LoadingSpinner from "../../components/LoadingSpinner.js";
import Pagination from "../../components/admin/Pagination.js";
import { ADMIN_PAGE_SIZE, formatDateTime } from "../../utils/admin.js";
import type { AdminAction } from "../../types/index.js";
import DataTable, { type DataColumn } from "../../components/common/DataTable.js";

const ACTION_STYLES: Record<AdminAction["action"], string> = {
  CREATE_USER: "bg-success-100 text-success-800",
  RESET_PASSWORD: "bg-info-50 text-info-700",
  BLOCK_USER: "bg-danger-50 text-danger-700",
  UNBLOCK_USER: "bg-success-100 text-success-800",
  REMOVE_PRODUCT: "bg-danger-50 text-danger-700",
  REMOVE_DONATION: "bg-danger-50 text-danger-700",
  CANCEL_ORDER: "bg-warning-50 text-warning-700",
  UPDATE_PROFILE: "bg-info-50 text-info-700",
  CREATE_ANNOUNCEMENT: "bg-info-50 text-info-700",
  END_ANNOUNCEMENT: "bg-neutral-100 text-neutral-700",
  APPROVE_CREDIT_REQUEST: "bg-success-100 text-success-800",
  REJECT_CREDIT_REQUEST: "bg-danger-50 text-danger-700",
  ADJUST_CREDITS: "bg-warning-50 text-warning-700",
  CREATE_COMPANY: "bg-success-100 text-success-800",
  UPDATE_COMPANY: "bg-info-50 text-info-700",
  BLOCK_COMPANY: "bg-danger-50 text-danger-700",
  UNBLOCK_COMPANY: "bg-success-100 text-success-800",
  DEACTIVATE_BRANCH: "bg-neutral-100 text-neutral-700",
  REACTIVATE_BRANCH: "bg-success-100 text-success-800",
  ATTACH_BRANCH: "bg-info-50 text-info-700",
  SEND_INVITATION: "bg-info-50 text-info-700",
  RESEND_INVITATION: "bg-info-50 text-info-700",
  SEND_PASSWORD_RESET_LINK: "bg-info-50 text-info-700",
};

const DRAWER_ID = "admin-actions-filters";

function AdminActionsPage() {
  const { t } = useTranslation();
  const [action, setAction] = useState("");
  const { page, offset, setPage } = useAdminPage();

  const { data: actions, total, loading, error } = useFetch<AdminAction>("/admin/actions", "actions", {
    action,
    limit: ADMIN_PAGE_SIZE,
    offset,
  });
  useKeepPageInRange(page, total, setPage);

  const actionTypes = t("admin.actionTypes", { returnObjects: true }) as Record<string, string>;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const changeAction = (value: string) => {
    setAction(value);
    setPage(1);
  };
  const activeFilters: ActiveFilter[] = action
    ? [
        {
          key: "action",
          label: actionTypes[action] ?? action,
          removeLabel: t("listFilters.remove", { filter: t("admin.actions.columnAction") }),
          onRemove: () => changeAction(""),
        },
      ]
    : [];

  // Phone cards: what was affected and the action as the pill, the reason, the admin and the time.
  const columns: DataColumn<AdminAction>[] = [
    {
      id: "action",
      header: t("admin.actions.columnAction"),
      card: "status",
      cell: (row) => (
        <span className={`${STATUS_PILL} ${ACTION_STYLES[row.action]}`}>
          {actionTypes[row.action] ?? row.action}
        </span>
      ),
    },
    {
      id: "target",
      header: t("admin.actions.columnTarget"),
      card: "title",
      cell: (row) => (
        <>
          {row.announcement_title && <p className="font-bold text-neutral-900">{row.announcement_title}</p>}
          {(row.product_name || row.donation_name) && (
            <p className="font-bold text-neutral-900">{row.product_name || row.donation_name}</p>
          )}
          {row.target_company_id && (
            <Link to={`/admin/companies/${row.target_company_id}`} className="block font-bold text-brand-800 hover:text-brand-900 hover:underline">
              {row.company_name}
            </Link>
          )}
          {row.target_user_id ? (
            <Link to={`/admin/users/${row.target_user_id}`} className="font-semibold text-brand-800 hover:text-brand-900 hover:underline">
              {row.target_business_name || row.target_email}
            </Link>
          ) : (
            !row.announcement_title && !row.target_company_id && <span className="text-neutral-600">—</span>
          )}
        </>
      ),
    },
    {
      id: "reason",
      header: t("admin.actions.columnReason"),
      className: "hidden lg:table-cell",
      cellClassName: "max-w-xs text-neutral-600",
      cardStacked: true,
      cell: (row) => row.reason || "—",
      cardCell: (row) => row.reason,
    },
    {
      id: "admin",
      header: t("admin.actions.columnAdmin"),
      className: "hidden md:table-cell",
      cellClassName: "text-neutral-600",
      cell: (row) => row.admin_email,
    },
    {
      id: "time",
      header: t("admin.actions.columnTime"),
      cellClassName: "whitespace-nowrap text-neutral-600 tabular-nums",
      cell: (row) => formatDateTime(row.created_at),
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <PageHeader
        icon={ClipboardList}
        title={t("admin.actions.title")}
        subtitle={t("admin.actions.subtitle")}
        count={total === null ? undefined : t("admin.actions.count", { count: total })}
        className=""
      />

      <FilterBar
        activeFilters={activeFilters}
        onOpenFilters={() => setDrawerOpen(true)}
        filtersOpen={drawerOpen}
        drawerId={DRAWER_ID}
        onClear={() => changeAction("")}
        canClear={Boolean(action)}
      />

      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <LoadErrorState />
      ) : actions.length === 0 ? (
        action ? (
          <EmptyCard
            icon={SearchX}
            title={t("admin.actions.noResultsTitle")}
            text={t("admin.actions.noResultsSubtitle")}
            action={{ label: t("filters.clear"), onClick: () => changeAction("") }}
          />
        ) : (
          <EmptyCard icon={ClipboardList} title={t("admin.actions.emptyTitle")} text={t("admin.actions.emptySubtitle")} />
        )
      ) : (
        <>
          <DataTable
            {...ADMIN_TABLE}
            label={t("admin.actions.title")}
            rows={actions}
            rowKey={(row) => row.id}
            rowClassName={`${ADMIN_TABLE.rowClassName} align-top`}
            columns={columns}
          />
          <Pagination total={total ?? 0} limit={ADMIN_PAGE_SIZE} offset={offset} onChange={(next) => setPage(next / ADMIN_PAGE_SIZE + 1)} />
        </>
      )}

      {drawerOpen && (
        <FilterDrawer id={DRAWER_ID} onClose={() => setDrawerOpen(false)} onClear={() => changeAction("")} canClear={Boolean(action)}>
          <FilterField label={t("admin.actions.columnAction")} htmlFor="admin-actions-action">
            <span className="relative block">
              <ListFilter className="pointer-events-none absolute top-1/2 left-3.5 h-[18px] w-[18px] -translate-y-1/2 text-neutral-500" aria-hidden="true" />
              <select id="admin-actions-action" value={action} onChange={(e) => changeAction(e.target.value)} className={FILTER_SELECT_CLASS}>
                <option value="">{t("admin.actions.allActions")}</option>
                {Object.entries(actionTypes).map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 h-[18px] w-[18px] -translate-y-1/2 text-neutral-600" aria-hidden="true" />
            </span>
          </FilterField>
        </FilterDrawer>
      )}
    </div>
  );
}

export default AdminActionsPage;
