import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import {
  Ban,
  Building2,
  ReceiptText,
  CircleCheck,
  Clock,
  HeartHandshake,
  History,
  KeyRound,
  Link2,
  PencilLine,
  Lock,
  Mail,
  MailPlus,
  MapPin,
  Package,
  PackageCheck,
  Phone,
  ShieldCheck,
  UserRound,
  UserRoundX,
} from "lucide-react";
import api, { apiErrorMessage } from "../../api/axios.js";
import { useAuth } from "../../context/AuthContext.js";
import LoadingSpinner from "../../components/LoadingSpinner.js";
import DemoLockButton from "../../components/common/DemoLockButton.js";
import { isProtectedDemoAccount, useAppConfig } from "../../hooks/useAppConfig.js";
import Breadcrumbs, { BreadcrumbPlaceholder } from "../../components/Breadcrumbs.js";
import EmptyCard from "../../components/common/EmptyCard.js";
import PageHeader from "../../components/common/PageHeader.js";
import { CARD } from "../../components/form/cardFormStyles.js";
import { ROW_BUTTON_DANGER, ROW_BUTTON_PRIMARY, ROW_BUTTON_SECONDARY, STATUS_PILL } from "../../components/common/buttonStyles.js";
import DetailItem from "../../components/product/DetailItem.js";
import StatCard from "../../components/dashboard/StatCard.js";
import UserCreditsPanel from "../../components/admin/UserCreditsPanel.js";
import ConfirmModal from "../../components/common/ConfirmModal.js";
import EditProfileModal from "../../components/admin/EditProfileModal.js";
import SetPasswordModal from "../../components/admin/SetPasswordModal.js";
import { ROLE_STYLES, accountName, formatDateTime } from "../../utils/admin.js";
import { getAccountSetup } from "../../utils/accountSetup.js";
import type { AccountEvent, AdminAction, AdminUserCounts, User } from "../../types/index.js";

type Dialog = "block" | "unblock" | "password" | "profile" | "invitation" | "resetLink" | null;

function AdminUserDetailsPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { user: me } = useAuth();
  const config = useAppConfig();
  const [user, setUser] = useState<User | null>(null);
  const [counts, setCounts] = useState<AdminUserCounts | null>(null);
  const [actions, setActions] = useState<AdminAction[]>([]);
  const [events, setEvents] = useState<AccountEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await api.get(`/admin/users/${id}`);
      setUser(response.data.user);
      setCounts(response.data.counts);
      setActions(response.data.actions);
      setEvents(response.data.events ?? []);
    } catch (err) {
      console.error(err);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const closeDialog = () => {
    setDialog(null);
  };

  // Runs one admin action once (busy blocks double clicks), then reloads the user. An action that
  // emails the user says on the demo site that no email went out.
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

  const section = { label: t("sidebar.adminUsers"), to: "/admin/users" };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl pb-16">
        <Breadcrumbs items={[section, { label: <BreadcrumbPlaceholder /> }]} />
        <LoadingSpinner />
      </div>
    );
  }

  if (!user || !counts) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 pb-16">
        <Breadcrumbs items={[section]} />
        <EmptyCard
          icon={UserRoundX}
          title={t("admin.userDetails.notFoundTitle")}
          text={t("admin.userDetails.notFoundSubtitle")}
          link={{ to: "/admin/users", label: t("admin.userDetails.back") }}
        />
      </div>
    );
  }

  const roles = t("admin.roles", { returnObjects: true }) as Record<string, string>;
  const actionTypes = t("admin.actionTypes", { returnObjects: true }) as Record<string, string>;
  const eventTypes = t("admin.accountEvents", { returnObjects: true }) as Record<string, string>;
  const name = accountName(user);
  const fullName = `${user.first_name ?? ""} ${user.last_name ?? ""}`.trim();
  const isOwnAccount = me?.id === user.id;
  // Stores and restaurants have a business profile, activity and credits; a company
  // headquarters login has a name and a phone and belongs to its company.
  const isBusiness = user.role === "STORE" || user.role === "RESTAURANT";
  const isCompany = user.role === "COMPANY";
  // An emailed link only helps an account that can sign in; an invitation only before the first login.
  const canGetLink = !user.is_blocked && !user.company_is_blocked && !user.deactivated_at;
  const neverLoggedIn = !user.last_login_at;
  // A seeded demo account on the demo site: its login and access stay as they are (the server
  // refuses these actions too).
  const demoLocked = isProtectedDemoAccount(config, user.email);

  const secondaryButton = ROW_BUTTON_SECONDARY;
  // A section's title row, as the overview panels (a 36 px icon tile and the title).
  const sectionTitle = "mb-4 flex items-center gap-2.5 text-lg font-extrabold text-neutral-900";
  const sectionIcon = "flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-50 text-brand-800";

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <Breadcrumbs items={[section, { label: name }]} />

      <section className={`${CARD} p-5 sm:p-6`}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <PageHeader
            icon={UserRound}
            title={<span className="block break-words">{name}</span>}
            className="min-w-0 flex-1"
            subtitle={
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-neutral-600">
              <span className={`${STATUS_PILL} ${ROLE_STYLES[user.role]}`}>
                {roles[user.role]}
              </span>
              {user.is_blocked ? (
                <span className={`${STATUS_PILL} bg-danger-50 text-danger-700`}>
                  {t("admin.common.blocked")}
                </span>
              ) : user.deactivated_at ? (
                <span className={`${STATUS_PILL} bg-neutral-100 text-neutral-600`}>
                  {t("company.branchStatus.deactivated")}
                </span>
              ) : user.company_is_blocked ? (
                <span className={`${STATUS_PILL} bg-danger-50 text-danger-700`}>
                  {t("admin.common.companyBlocked")}
                </span>
              ) : getAccountSetup(user).missingFields.length > 0 ? (
                <span className={`${STATUS_PILL} bg-warning-100 text-warning-800`}>
                  {t("admin.common.incompleteProfile")}
                </span>
              ) : null}
              {neverLoggedIn && (
                <span className={`${STATUS_PILL} bg-neutral-100 text-neutral-700`}>
                  {t("admin.userDetails.neverLoggedIn")}
                </span>
              )}
              {user.must_change_password && (
                <span className={`${STATUS_PILL} bg-info-50 text-info-700`}>
                  {t("admin.common.pendingPassword")}
                </span>
              )}
              <span className="inline-flex min-w-0 items-center gap-1.5 break-all">
                <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                {user.email}
              </span>
            </div>
            }
          />

          <div className="flex flex-wrap gap-2 lg:max-w-[420px] lg:justify-end">
            <button type="button" onClick={() => setDialog("profile")} className={secondaryButton}>
              <PencilLine className="h-4 w-4" aria-hidden="true" />
              {t("admin.userDetails.editProfile")}
            </button>
            <DemoLockButton locked={demoLocked} onClick={() => setDialog("password")} className={secondaryButton}>
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              {t("admin.userDetails.setPassword")}
            </DemoLockButton>
            {canGetLink && (
              <DemoLockButton locked={demoLocked} onClick={() => setDialog("resetLink")} className={secondaryButton}>
                <Link2 className="h-4 w-4" aria-hidden="true" />
                {t("admin.userDetails.sendResetLink")}
              </DemoLockButton>
            )}
            {canGetLink && neverLoggedIn && (
              <DemoLockButton locked={demoLocked} onClick={() => setDialog("invitation")} className={secondaryButton}>
                <MailPlus className="h-4 w-4" aria-hidden="true" />
                {t("admin.userDetails.resendInvitation")}
              </DemoLockButton>
            )}
            {user.is_blocked ? (
              <button
                type="button"
                onClick={() => setDialog("unblock")}
                className={ROW_BUTTON_PRIMARY}
              >
                <CircleCheck className="h-4 w-4" aria-hidden="true" />
                {t("admin.userDetails.unblock")}
              </button>
            ) : (
              !isOwnAccount && (
                <DemoLockButton
                  locked={demoLocked}
                  align="end"
                  onClick={() => setDialog("block")}
                  className={ROW_BUTTON_DANGER}
                >
                  <Ban className="h-4 w-4" aria-hidden="true" />
                  {t("admin.userDetails.block")}
                </DemoLockButton>
              )
            )}
          </div>
        </div>

        {isOwnAccount && <p className="mt-4 text-sm text-neutral-600">{t("admin.userDetails.ownAccount")}</p>}

        {user.is_blocked && (
          <div className="mt-5 rounded-2xl border border-danger-100 bg-danger-50 px-4 py-3 text-sm text-danger-700">
            <p className="font-semibold">{t("admin.userDetails.blockedSection")}</p>
            <p className="mt-1">
              {t("admin.common.reasonLabel")}: {user.blocked_reason}
            </p>
            {user.blocked_at && (
              <p className="mt-1 text-xs text-danger-700">
                {t("admin.userDetails.blockedAt")}: {formatDateTime(user.blocked_at)}
              </p>
            )}
          </div>
        )}

        <dl className="mt-6 grid grid-cols-1 gap-4 rounded-2xl bg-[#FAFAF7] p-4 sm:grid-cols-2 lg:grid-cols-3">
          <DetailItem icon={UserRound} label={t("admin.userDetails.name")} value={fullName || "—"} />
          {/* A company headquarters login or a branch: its company, linked to the company page. */}
          {user.company_id && (
            <DetailItem
              icon={Building2}
              label={t("admin.userDetails.company")}
              value={
                <Link
                  to={`/admin/companies/${user.company_id}`}
                  className="font-bold text-brand-800 hover:text-brand-900 hover:underline"
                >
                  {user.company_name}
                </Link>
              }
            />
          )}
          {isCompany && <DetailItem icon={Phone} label={t("admin.userDetails.phone")} value={user.phone || "—"} />}
          {isBusiness && (
            <>
              <DetailItem icon={Building2} label={t("admin.userDetails.businessName")} value={user.business_name || "—"} />
              <DetailItem icon={MapPin} label={t("admin.userDetails.city")} value={user.city || "—"} />
              <DetailItem icon={Phone} label={t("admin.userDetails.phone")} value={user.phone || "—"} />
              <DetailItem icon={MapPin} label={t("admin.userDetails.address")} value={user.address || "—"} />
            </>
          )}
          <DetailItem
            icon={Clock}
            label={t("admin.userDetails.created")}
            value={user.created_at ? formatDateTime(user.created_at) : "—"}
          />
        </dl>
      </section>

      {isBusiness && (
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-neutral-900">{t("admin.userDetails.statsSection")}</h2>
            <div className="flex flex-wrap gap-2">
              {user.role === "STORE" && (
                <Link to={`/admin/products?store_id=${user.id}`} className={secondaryButton}>
                  <Package className="h-4 w-4" aria-hidden="true" />
                  {t("admin.userDetails.viewProducts")}
                </Link>
              )}
              <Link to={`/admin/orders?user_id=${user.id}`} className={secondaryButton}>
                <ReceiptText className="h-4 w-4" aria-hidden="true" />
                {t("admin.userDetails.viewOrders")}
              </Link>
              <Link to={`/admin/donations?donor_id=${user.id}`} className={secondaryButton}>
                <HeartHandshake className="h-4 w-4" aria-hidden="true" />
                {t("admin.userDetails.viewDonations")}
              </Link>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {user.role === "STORE" && (
              <>
                <StatCard variant="kpi" icon={Package} label={t("admin.userDetails.products")} value={counts.products} />
                <StatCard variant="kpi" icon={PackageCheck} label={t("admin.userDetails.activeProducts")} value={counts.active_products} tone="success" />
              </>
            )}
            <StatCard variant="kpi" icon={ReceiptText} label={t("admin.userDetails.orders")} value={counts.orders} tone="accent" />
            <StatCard variant="kpi" icon={Clock} label={t("admin.userDetails.pendingOrders")} value={counts.pending_orders} tone="warning" />
            <StatCard variant="kpi" icon={CircleCheck} label={t("admin.userDetails.completedOrders")} value={counts.completed_orders} tone="success" />
            <StatCard variant="kpi" icon={HeartHandshake} label={t("admin.userDetails.donations")} value={counts.donations} />
          </div>
        </section>
      )}

      {/* Only stores pay credits. */}
      {user.role === "STORE" && <UserCreditsPanel userId={user.id} />}

      <section className={`${CARD} p-5 sm:p-6`}>
        <h2 className={sectionTitle}>
          <span className={sectionIcon}>
            <History className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </span>
          {t("admin.userDetails.historySection")}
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
                    {(action.product_name || action.donation_name) && (
                      <span className="font-normal text-neutral-600">: {action.product_name || action.donation_name}</span>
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

      {/* What the user did to their own account (e.g. a password reset by email), apart from the admin log. */}
      <section className={`${CARD} p-5 sm:p-6`}>
        <h2 className={sectionTitle}>
          <span className={sectionIcon}>
            <UserRound className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </span>
          {t("admin.userDetails.activitySection")}
        </h2>
        {events.length === 0 ? (
          <p className="text-sm text-neutral-600">{t("admin.userDetails.noActivity")}</p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {events.map((event) => (
              <li key={event.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between">
                <p className="text-sm font-bold text-neutral-900">{eventTypes[event.event] ?? event.event}</p>
                <p className="shrink-0 text-xs text-neutral-600 tabular-nums sm:text-right">
                  {formatDateTime(event.created_at)}
                  {event.ip && (
                    <>
                      <br />
                      {t("admin.userDetails.fromIp", { ip: event.ip })}
                    </>
                  )}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {dialog === "profile" && (
        <EditProfileModal
          user={user}
          name={name}
          onClose={closeDialog}
          onSaved={() => {
            closeDialog();
            load();
          }}
        />
      )}

      {dialog === "block" && (
        <ConfirmModal
          variant="danger"
          icon={Ban}
          reason
          title={t("admin.userDetails.blockTitle")}
          message={t("admin.userDetails.blockText", { name })}
          confirmLabel={t("admin.userDetails.confirmBlock")}
          cancelLabel={t("admin.common.cancel")}
          busy={busy}
          onConfirm={(reason) => run(() => api.post(`/admin/users/${id}/block`, { reason }))}
          onClose={closeDialog}
        />
      )}

      {dialog === "unblock" && (
        <ConfirmModal
          variant="success"
          icon={ShieldCheck}
          title={t("admin.userDetails.unblockTitle")}
          message={t("admin.userDetails.unblockText", { name })}
          confirmLabel={t("admin.userDetails.confirmUnblock")}
          cancelLabel={t("admin.common.cancel")}
          busy={busy}
          onConfirm={() => run(() => api.post(`/admin/users/${id}/unblock`))}
          onClose={closeDialog}
        />
      )}

      {dialog === "invitation" && (
        <ConfirmModal
          variant="success"
          icon={MailPlus}
          title={t("admin.userDetails.resendInvitationTitle")}
          message={t("admin.userDetails.resendInvitationText", { email: user.email })}
          confirmLabel={t("admin.userDetails.confirmSend")}
          cancelLabel={t("admin.common.cancel")}
          busy={busy}
          onConfirm={() => run(() => api.post(`/admin/users/${id}/invitation`), true)}
          onClose={closeDialog}
        />
      )}

      {dialog === "resetLink" && (
        <ConfirmModal
          variant="success"
          icon={Link2}
          title={t("admin.userDetails.sendResetLinkTitle")}
          message={t("admin.userDetails.sendResetLinkText", { email: user.email })}
          confirmLabel={t("admin.userDetails.confirmSend")}
          cancelLabel={t("admin.common.cancel")}
          busy={busy}
          onConfirm={() => run(() => api.post(`/admin/users/${id}/password-reset-link`), true)}
          onClose={closeDialog}
        />
      )}

      {dialog === "password" && (
        <SetPasswordModal
          name={name}
          busy={busy}
          onConfirm={(password) => run(() => api.patch(`/admin/users/${id}/password`, { password }))}
          onClose={closeDialog}
        />
      )}
    </div>
  );
}

export default AdminUserDetailsPage;
