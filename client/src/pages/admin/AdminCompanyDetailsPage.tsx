import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import {
  Ban,
  Building2,
  CircleCheck,
  Clock,
  FileText,
  History,
  KeyRound,
  Link2,
  PencilLine,
  Power,
  ShieldCheck,
  Store,
} from "lucide-react";
import api, { apiErrorMessage, assetUrl } from "../../api/axios.js";
import LoadingSpinner from "../../components/LoadingSpinner.js";
import Breadcrumbs, { BreadcrumbPlaceholder } from "../../components/Breadcrumbs.js";
import EmptyCard from "../../components/common/EmptyCard.js";
import BranchStatusPill from "../../components/company/BranchStatusPill.js";
import { CARD } from "../../components/form/cardFormStyles.js";
import { ROW_BUTTON_DANGER, ROW_BUTTON_PRIMARY, ROW_BUTTON_SECONDARY, STATUS_PILL } from "../../components/common/buttonStyles.js";
import DetailItem from "../../components/product/DetailItem.js";
import ConfirmModal from "../../components/common/ConfirmModal.js";
import EditCompanyModal from "../../components/admin/EditCompanyModal.js";
import AttachStoreModal from "../../components/admin/AttachStoreModal.js";
import DemoLockButton from "../../components/common/DemoLockButton.js";
import { isProtectedDemoAccount, useAppConfig } from "../../hooks/useAppConfig.js";
import { formatDateTime } from "../../utils/admin.js";
import type { AdminCompanyDetails } from "../../types/index.js";

type Dialog =
  | "block"
  | "unblock"
  | "edit"
  | "attach"
  | { kind: "deactivate" | "reactivate"; branch: AdminCompanyDetails["branches"][number] }
  | null;

function AdminCompanyDetailsPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const config = useAppConfig();
  const [details, setDetails] = useState<AdminCompanyDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await api.get(`/admin/companies/${id}`);
      setDetails(response.data);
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

  const closeDialog = () => setDialog(null);

  // Runs one admin action once (busy blocks double clicks), then reloads the company.
  const run = async (request: () => Promise<{ data: { message: string } }>) => {
    if (busy) return;
    setBusy(true);
    try {
      const response = await request();
      toast.success(response.data.message);
      closeDialog();
      await load();
    } catch (err) {
      toast.error(apiErrorMessage(err) || t("admin.common.actionError"));
    } finally {
      setBusy(false);
    }
  };

  const section = { label: t("sidebar.adminCompanies"), to: "/admin/companies" };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl pb-16">
        <Breadcrumbs items={[section, { label: <BreadcrumbPlaceholder /> }]} />
        <LoadingSpinner />
      </div>
    );
  }

  if (!details) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 pb-16">
        <Breadcrumbs items={[section]} />
        <EmptyCard
          icon={Building2}
          title={t("admin.companyDetails.notFoundTitle")}
          text={t("admin.companyDetails.notFoundSubtitle")}
          link={{ to: "/admin/companies", label: t("admin.companyDetails.back") }}
        />
      </div>
    );
  }

  const { company, hqUsers, branches, actions } = details;
  // On the demo site the demo chain cannot be blocked and its seeded branches cannot be deactivated
  // (the server refuses it too).
  const companyDemoLocked = [...hqUsers, ...branches].some((account) => isProtectedDemoAccount(config, account.email));
  const actionTypes = t("admin.actionTypes", { returnObjects: true }) as Record<string, string>;
  const secondaryButton = ROW_BUTTON_SECONDARY;
  // A section card and its title row, as the overview panels (a 36 px icon tile and the title).
  const sectionCard = `${CARD} p-5 sm:p-6`;
  const sectionTitle = "mb-4 flex items-center gap-2.5 text-lg font-extrabold text-neutral-900";
  const sectionIcon = "flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-50 text-brand-800";

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <Breadcrumbs items={[section, { label: company.name }]} />

      <section className={sectionCard}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-brand-100 text-brand-800">
              {company.logo_url ? (
                <img src={assetUrl(company.logo_url)} alt={company.name} className="h-full w-full object-cover" />
              ) : (
                <Building2 className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <h1 className="text-[26px] leading-tight font-extrabold tracking-[-0.02em] break-words text-neutral-900 sm:text-[30px]">{company.name}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {company.is_blocked ? (
                  <span className={`${STATUS_PILL} bg-danger-50 text-danger-700`}>
                    {t("admin.common.blocked")}
                  </span>
                ) : (
                  <span className={`${STATUS_PILL} bg-success-100 text-success-800`}>
                    {t("admin.common.active")}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setDialog("edit")} className={secondaryButton}>
              <PencilLine className="h-4 w-4" aria-hidden="true" />
              {t("admin.companyDetails.edit")}
            </button>
            {company.is_blocked ? (
              <button
                type="button"
                onClick={() => setDialog("unblock")}
                className={ROW_BUTTON_PRIMARY}
              >
                <CircleCheck className="h-4 w-4" aria-hidden="true" />
                {t("admin.companyDetails.unblock")}
              </button>
            ) : (
              <DemoLockButton
                locked={companyDemoLocked}
                align="end"
                onClick={() => setDialog("block")}
                className={ROW_BUTTON_DANGER}
              >
                <Ban className="h-4 w-4" aria-hidden="true" />
                {t("admin.companyDetails.block")}
              </DemoLockButton>
            )}
          </div>
        </div>

        {company.is_blocked && (
          <div className="mt-5 rounded-2xl border border-danger-100 bg-danger-50 px-4 py-3 text-sm text-danger-700">
            <p className="font-semibold">{t("admin.companyDetails.blockedSection")}</p>
            <p className="mt-1">
              {t("admin.common.reasonLabel")}: {company.blocked_reason}
            </p>
            {company.blocked_at && (
              <p className="mt-1 text-xs text-danger-700">
                {t("admin.userDetails.blockedAt")}: {formatDateTime(company.blocked_at)}
              </p>
            )}
          </div>
        )}

        <dl className="mt-6 grid grid-cols-1 gap-4 rounded-2xl bg-[#FAFAF7] p-4 sm:grid-cols-2">
          <DetailItem icon={Building2} label={t("admin.companyDetails.name")} value={company.name} />
          <DetailItem
            icon={Clock}
            label={t("admin.userDetails.created")}
            value={company.created_at ? formatDateTime(company.created_at) : "—"}
          />
          <DetailItem
            icon={FileText}
            label={t("admin.companyDetails.description")}
            value={company.description || "—"}
            valueClassName="whitespace-pre-line font-normal text-neutral-900"
            className="sm:col-span-2"
          />
        </dl>
      </section>

      <section className={sectionCard}>
        <h2 className={sectionTitle}>
          <span className={sectionIcon}>
            <KeyRound className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </span>
          {t("admin.companyDetails.hqSection")}
        </h2>
        {hqUsers.length === 0 ? (
          <p className="text-sm text-neutral-600">—</p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {hqUsers.map((hq) => {
              const fullName = `${hq.first_name ?? ""} ${hq.last_name ?? ""}`.trim();
              return (
                <li key={hq.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <Link to={`/admin/users/${hq.id}`} className="font-bold text-brand-800 hover:text-brand-900 hover:underline">
                      {hq.email}
                    </Link>
                    <p className="text-sm text-neutral-600">
                      {[fullName, hq.phone].filter(Boolean).join(" · ") || t("admin.companyDetails.profileNotFilled")}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {hq.is_blocked && (
                      <span className={`${STATUS_PILL} bg-danger-50 text-danger-700`}>
                        {t("admin.common.blocked")}
                      </span>
                    )}
                    {!hq.last_login_at && (
                      <span className={`${STATUS_PILL} bg-neutral-100 text-neutral-700`}>
                        {t("admin.userDetails.neverLoggedIn")}
                      </span>
                    )}
                    {hq.must_change_password && (
                      <span className={`${STATUS_PILL} bg-info-50 text-info-700`}>
                        {t("admin.common.pendingPassword")}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className={sectionCard}>
        <h2 className={sectionTitle}>
          <span className={sectionIcon}>
            <Store className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </span>
          {t("admin.companyDetails.branchesSection")}
        </h2>
        {branches.length === 0 ? (
          <EmptyCard
            variant="inline"
            icon={Store}
            title={t("admin.companyDetails.noBranchesTitle")}
            text={t("admin.companyDetails.noBranchesSubtitle")}
          />
        ) : (
          <ul className="divide-y divide-neutral-100">
            {branches.map((branch) => (
              <li key={branch.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <Link to={`/admin/users/${branch.id}`} className="group min-w-0 rounded-sm focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand-300">
                  <p className="truncate font-bold text-brand-800 group-hover:text-brand-900 group-hover:underline">{branch.business_name || branch.email}</p>
                  <p className="text-sm text-neutral-600">
                    {[branch.city, t("company.branches.activeProducts", { count: branch.active_products })]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </Link>
                <div className="flex shrink-0 items-center gap-2">
                  <BranchStatusPill status={branch.status} />
                  {branch.status === "deactivated" ? (
                    <button
                      type="button"
                      onClick={() => setDialog({ kind: "reactivate", branch })}
                      className={secondaryButton}
                    >
                      {t("company.branchDetails.reactivate")}
                    </button>
                  ) : (
                    <DemoLockButton
                      locked={isProtectedDemoAccount(config, branch.email)}
                      align="end"
                      onClick={() => setDialog({ kind: "deactivate", branch })}
                      className={ROW_BUTTON_DANGER}
                    >
                      {t("company.branchDetails.deactivate")}
                    </DemoLockButton>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={() => setDialog("attach")} className={`${secondaryButton} mt-4`}>
          <Link2 className="h-4 w-4" aria-hidden="true" />
          {t("admin.companyDetails.attachButton")}
        </button>
      </section>

      <section className={sectionCard}>
        <h2 className={sectionTitle}>
          <span className={sectionIcon}>
            <History className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </span>
          {t("admin.companyDetails.historySection")}
        </h2>
        {actions.length === 0 ? (
          <p className="text-sm text-neutral-600">{t("admin.userDetails.noHistory")}</p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {actions.map((action) => (
              <li key={action.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-neutral-900">
                    {actionTypes[action.action] ?? action.action}
                    {action.target_business_name && (
                      <span className="font-normal text-neutral-600">: {action.target_business_name}</span>
                    )}
                  </p>
                  {action.reason && <p className="mt-0.5 text-sm text-neutral-600">{action.reason}</p>}
                </div>
                <p className="shrink-0 text-xs text-neutral-600 tabular-nums sm:text-right">
                  {formatDateTime(action.created_at)}
                  <br />
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    {action.admin_email}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {dialog === "edit" && (
        <EditCompanyModal
          company={company}
          onClose={closeDialog}
          onSaved={() => {
            closeDialog();
            load();
          }}
        />
      )}

      {dialog === "attach" && (
        <AttachStoreModal
          companyId={company.id}
          companyName={company.name}
          onClose={closeDialog}
          onAttached={() => {
            closeDialog();
            load();
          }}
        />
      )}

      {dialog !== null && typeof dialog === "object" && (
        <ConfirmModal
          variant={dialog.kind === "deactivate" ? "danger" : "success"}
          icon={dialog.kind === "deactivate" ? Power : CircleCheck}
          title={t(
            dialog.kind === "deactivate"
              ? "company.branchDetails.deactivateConfirmTitle"
              : "company.branchDetails.reactivateConfirmTitle",
          )}
          message={t(
            dialog.kind === "deactivate"
              ? "admin.companyDetails.deactivateBranchText"
              : "company.branchDetails.reactivateConfirmText",
            { name: dialog.branch.business_name ?? dialog.branch.email },
          )}
          confirmLabel={t(
            dialog.kind === "deactivate" ? "company.branchDetails.deactivate" : "company.branchDetails.reactivate",
          )}
          cancelLabel={t("admin.common.cancel")}
          busy={busy}
          onConfirm={() =>
            run(() => api.post(`/admin/companies/${company.id}/branches/${dialog.branch.id}/${dialog.kind}`))
          }
          onClose={closeDialog}
        />
      )}

      {dialog === "block" && (
        <ConfirmModal
          variant="danger"
          icon={Ban}
          reason
          title={t("admin.companyDetails.blockTitle")}
          message={t("admin.companyDetails.blockText", { name: company.name })}
          confirmLabel={t("admin.companyDetails.confirmBlock")}
          cancelLabel={t("admin.common.cancel")}
          busy={busy}
          onConfirm={(reason) => run(() => api.post(`/admin/companies/${id}/block`, { reason }))}
          onClose={closeDialog}
        />
      )}

      {dialog === "unblock" && (
        <ConfirmModal
          variant="success"
          icon={ShieldCheck}
          title={t("admin.companyDetails.unblockTitle")}
          message={t("admin.companyDetails.unblockText", { name: company.name })}
          confirmLabel={t("admin.companyDetails.confirmUnblock")}
          cancelLabel={t("admin.common.cancel")}
          busy={busy}
          onConfirm={() => run(() => api.post(`/admin/companies/${id}/unblock`))}
          onClose={closeDialog}
        />
      )}
    </div>
  );
}

export default AdminCompanyDetailsPage;
