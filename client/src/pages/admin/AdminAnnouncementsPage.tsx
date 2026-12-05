import { useId, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import type { LucideIcon } from "lucide-react";
import { CalendarClock, Languages, Megaphone, Send, Store, Users, UtensilsCrossed } from "lucide-react";
import api, { apiErrorMessage } from "../../api/axios.js";
import { useFetch } from "../../hooks/useFetch.js";
import { useAdminPage, useKeepPageInRange } from "../../hooks/useAdminPage.js";
import PageHeader from "../../components/common/PageHeader.js";
import DateInput from "../../components/form/DateInput.js";
import { CardField, FormCard, cardFieldProps, cardInputClass } from "../../components/form/FormCard.js";
import { CARD, FOCUS_RING } from "../../components/form/cardFormStyles.js";
import { ADMIN_TABLE } from "../../components/admin/adminTable.js";
import { ROW_BUTTON_DANGER, STATUS_PILL } from "../../components/common/buttonStyles.js";
import RequiredHint from "../../components/form/RequiredHint.js";
import { useFormValidation } from "../../hooks/useFormValidation.js";
import { isBlank, REQUIRED } from "../../utils/validation.js";
import EmptyCard from "../../components/common/EmptyCard.js";
import LoadErrorState from "../../components/product/LoadErrorState.js";
import LoadingSpinner from "../../components/LoadingSpinner.js";
import ConfirmModal from "../../components/common/ConfirmModal.js";
import Pagination from "../../components/admin/Pagination.js";
import { ADMIN_PAGE_SIZE, formatDateTime } from "../../utils/admin.js";
import { toDateInput } from "../../utils/expiry.js";
import type { AdminAnnouncement, AnnouncementAudience } from "../../types/index.js";
import DataTable, { type DataColumn } from "../../components/common/DataTable.js";

const AUDIENCES: { code: AnnouncementAudience; icon: LucideIcon }[] = [
  { code: "ALL", icon: Users },
  { code: "STORE", icon: Store },
  { code: "RESTAURANT", icon: UtensilsCrossed },
];

const MAX_TITLE = 120;
const MAX_BODY = 1000;

const EMPTY_FORM = { title_bs: "", body_bs: "", title_en: "", body_en: "", expires: "" };

function AdminAnnouncementsPage() {
  const { t } = useTranslation();
  const idPrefix = useId();
  const [audience, setAudience] = useState<AnnouncementAudience>("ALL");
  const [form, setForm] = useState(EMPTY_FORM);
  const [confirming, setConfirming] = useState(false);
  const [ending, setEnding] = useState<AdminAnnouncement | null>(null);
  const [busy, setBusy] = useState(false);
  // The Bosnian text is required; the English translation is optional, but needs both parts once one is filled.
  const englishRequired = { title_en: !isBlank(form.body_en), body_en: !isBlank(form.title_en) };
  const { formRef, errorFor, blur, validate, reset } = useFormValidation({
    title_bs: isBlank(form.title_bs) ? REQUIRED : undefined,
    body_bs: isBlank(form.body_bs) ? REQUIRED : undefined,
    title_en: englishRequired.title_en && isBlank(form.title_en) ? REQUIRED : undefined,
    body_en: englishRequired.body_en && isBlank(form.body_en) ? REQUIRED : undefined,
  });
  const { page, offset, setPage } = useAdminPage();

  const { data: announcements, total, loading, error: loadError, refetch } = useFetch<AdminAnnouncement>(
    "/admin/announcements",
    "announcements",
    { limit: ADMIN_PAGE_SIZE, offset },
  );
  useKeepPageInRange(page, total, setPage);

  const audiences = t("admin.announcements.audiences", { returnObjects: true }) as Record<string, string>;
  const descriptions = t("admin.announcements.audienceDescriptions", { returnObjects: true }) as Record<string, string>;
  const setField = (field: keyof typeof EMPTY_FORM) => (value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validate()) return;
    setConfirming(true);
  };

  const send = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const response = await api.post("/admin/announcements", {
        audience,
        title_bs: form.title_bs,
        body_bs: form.body_bs,
        title_en: form.title_en,
        body_en: form.body_en,
        // The chosen day is included: the announcement lasts until its end in local time.
        expires_at: form.expires ? new Date(`${form.expires}T23:59:59`).toISOString() : null,
      });
      toast.success(t("admin.announcements.sent", { count: response.data.recipients }));
      setForm(EMPTY_FORM);
      reset();
      setPage(1);
      refetch();
    } catch (err) {
      const message = apiErrorMessage(err);
      toast.error(message || t("admin.announcements.sendError"));
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  const end = async () => {
    if (!ending || busy) return;
    setBusy(true);
    try {
      await api.post(`/admin/announcements/${ending.id}/end`);
      toast.success(t("admin.announcements.ended"));
      setEnding(null);
      refetch();
    } catch (err) {
      const message = apiErrorMessage(err);
      toast.error(message || t("admin.common.actionError"));
    } finally {
      setBusy(false);
    }
  };

  const textField = (field: "title_bs" | "title_en", label: string, required: boolean) => (
    <CardField id={`${idPrefix}-${field}`} label={label} required={required} error={errorFor(field)}>
      <input
        {...cardFieldProps(`${idPrefix}-${field}`, { required, error: errorFor(field) })}
        type="text"
        value={form[field]}
        maxLength={MAX_TITLE}
        onChange={(e) => setField(field)(e.target.value)}
        onBlur={blur(field)}
        className={cardInputClass({ error: errorFor(field) })}
      />
    </CardField>
  );
  const bodyField = (field: "body_bs" | "body_en", label: string, required: boolean) => (
    <CardField id={`${idPrefix}-${field}`} label={label} required={required} error={errorFor(field)}>
      <textarea
        {...cardFieldProps(`${idPrefix}-${field}`, { required, error: errorFor(field) })}
        value={form[field]}
        maxLength={MAX_BODY}
        rows={4}
        onChange={(e) => setField(field)(e.target.value)}
        onBlur={blur(field)}
        className={cardInputClass({ error: errorFor(field), extra: "h-auto resize-none py-3" })}
      />
    </CardField>
  );

  const endButton = (announcement: AdminAnnouncement) =>
    announcement.is_active && (
      <button type="button" onClick={() => setEnding(announcement)} className={ROW_BUTTON_DANGER}>
        {t("admin.announcements.end")}
      </button>
    );
  // Phone cards: the title and text with the status, the audience, when and by whom it was sent and
  // its reach, and End as a full-width button.
  const columns: DataColumn<AdminAnnouncement>[] = [
    {
      id: "announcement",
      header: t("admin.announcements.columnAnnouncement"),
      card: "title",
      cellClassName: "max-w-xs",
      cell: (announcement) => (
        <>
          <p className="font-bold text-neutral-900">{announcement.title_bs}</p>
          <p className="line-clamp-2 text-xs text-neutral-600">{announcement.body_bs}</p>
        </>
      ),
    },
    {
      id: "audience",
      header: t("admin.announcements.columnAudience"),
      cellClassName: "whitespace-nowrap text-neutral-700",
      cell: (announcement) => audiences[announcement.audience],
    },
    {
      id: "sent",
      header: t("admin.announcements.columnSent"),
      className: "hidden md:table-cell",
      cellClassName: "whitespace-nowrap text-neutral-600 tabular-nums",
      cell: (announcement) => (
        <>
          {formatDateTime(announcement.created_at)}
          <br />
          <span className="text-xs">{announcement.admin_email}</span>
        </>
      ),
    },
    {
      id: "reach",
      header: t("admin.announcements.columnReach"),
      className: "hidden md:table-cell",
      cellClassName: "text-neutral-700 tabular-nums",
      cell: (announcement) => `${announcement.recipients} / ${announcement.dismissed}`,
    },
    {
      id: "status",
      header: t("admin.announcements.columnStatus"),
      card: "status",
      cell: (announcement) => (
        <>
          {announcement.is_active ? (
            <span className={`${STATUS_PILL} bg-success-100 text-success-800`}>
              {t("admin.announcements.statusActive")}
            </span>
          ) : (
            <span className={`${STATUS_PILL} bg-neutral-100 text-neutral-600`}>
              {t("admin.announcements.statusEnded")}
            </span>
          )}
          {announcement.is_active && announcement.expires_at && (
            <p className="mt-1 text-xs text-neutral-600">
              {t("admin.announcements.until", { date: formatDateTime(announcement.expires_at) })}
            </p>
          )}
        </>
      ),
    },
    {
      id: "actions",
      header: "",
      card: "actions",
      cellClassName: "text-right",
      cell: (announcement) => endButton(announcement),
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <PageHeader icon={Megaphone} title={t("admin.announcements.title")} subtitle={t("admin.announcements.subtitle")} className="" />

      <form
        ref={formRef}
        noValidate
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px]"
      >
        <div className="flex min-w-0 flex-col gap-5">
          <FormCard icon={Users} title={t("admin.announcements.audienceSection")} required>
            <div role="radiogroup" aria-label={t("admin.announcements.audienceSection")} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {AUDIENCES.map(({ code, icon: Icon }) => {
                const selected = audience === code;
                return (
                  <button
                    key={code}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setAudience(code)}
                    className={`flex cursor-pointer flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-colors ${FOCUS_RING} ${
                      selected ? "border-brand-800 bg-brand-50" : "border-neutral-200 bg-white hover:border-brand-200 hover:bg-[#F0FDF4]"
                    }`}
                  >
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${selected ? "bg-brand-800 text-white" : "bg-brand-50 text-brand-800"}`}
                    >
                      <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                    </span>
                    <span className="font-extrabold text-neutral-900">{audiences[code]}</span>
                    <span className="text-[13px] text-neutral-600">{descriptions[code]}</span>
                  </button>
                );
              })}
            </div>
          </FormCard>

          <FormCard icon={Megaphone} title={t("admin.announcements.bosnianSection")}>
            <div className="space-y-4">
              {textField("title_bs", t("admin.announcements.titleLabel"), true)}
              {bodyField("body_bs", t("admin.announcements.bodyLabel"), true)}
            </div>
          </FormCard>

          <FormCard icon={Languages} title={t("admin.announcements.englishSection")} description={t("admin.announcements.englishHint")}>
            <div className="space-y-4">
              {textField("title_en", `${t("admin.announcements.titleLabel")} (EN)`, englishRequired.title_en)}
              {bodyField("body_en", `${t("admin.announcements.bodyLabel")} (EN)`, englishRequired.body_en)}
            </div>
          </FormCard>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-22 lg:self-start">
          <section className={`${CARD} p-5`}>
            <DateInput
              variant="card"
              label={t("admin.announcements.expiresLabel")}
              value={form.expires}
              onChange={setField("expires")}
              min={toDateInput(new Date())}
            />
            <p className="mt-1.5 flex items-start gap-1.5 text-[13px] text-neutral-600">
              <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {t("admin.announcements.expiresHint")}
            </p>
          </section>

          <div>
            <p className="mb-2 text-sm font-bold text-neutral-900">{t("admin.announcements.preview")}</p>
            <div className="flex items-start gap-3 rounded-[20px] border border-info-100 bg-info-50 p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-info-700 shadow-sm">
                <Megaphone className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-info-700">{t("announcements.label")}</p>
                {form.title_bs || form.body_bs ? (
                  <>
                    <p className="mt-0.5 break-words font-semibold text-info-950">{form.title_bs}</p>
                    <p className="mt-0.5 whitespace-pre-line break-words text-sm text-info-900">{form.body_bs}</p>
                  </>
                ) : (
                  <p className="mt-0.5 text-sm text-info-800">{t("admin.announcements.previewEmpty")}</p>
                )}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className={`flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-brand-800 text-base font-extrabold text-white shadow-sm shadow-brand-800/20 transition-colors hover:bg-brand-900 disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`}
          >
            <Send className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            {t("admin.announcements.send")}
          </button>
          <RequiredHint className="-mt-1 text-center" />
        </aside>
      </form>

      <section className="space-y-3">
        <h2 className="text-xl font-extrabold text-neutral-900">{t("admin.announcements.listSection")}</h2>
        {loading ? (
          <LoadingSpinner />
        ) : loadError ? (
          <LoadErrorState />
        ) : announcements.length === 0 ? (
          <EmptyCard icon={Megaphone} title={t("admin.announcements.emptyTitle")} text={t("admin.announcements.emptySubtitle")} />
        ) : (
          <>
            <DataTable
              {...ADMIN_TABLE}
              label={t("admin.announcements.title")}
              rows={announcements}
              rowKey={(announcement) => announcement.id}
              rowClassName={`${ADMIN_TABLE.rowClassName} align-top`}
              columns={columns}
            />
            <Pagination total={total ?? 0} limit={ADMIN_PAGE_SIZE} offset={offset} onChange={(next) => setPage(next / ADMIN_PAGE_SIZE + 1)} />
          </>
        )}
      </section>

      {confirming && (
        <ConfirmModal
          variant="success"
          icon={Megaphone}
          title={t("admin.announcements.confirmTitle")}
          message={t("admin.announcements.confirmText", { title: form.title_bs, audience: audiences[audience] })}
          confirmLabel={t("admin.announcements.confirmSend")}
          cancelLabel={t("admin.common.cancel")}
          busy={busy}
          onConfirm={send}
          onClose={() => setConfirming(false)}
        />
      )}

      {ending && (
        <ConfirmModal
          variant="danger"
          title={t("admin.announcements.endTitle")}
          message={t("admin.announcements.endText", { title: ending.title_bs })}
          confirmLabel={t("admin.announcements.end")}
          cancelLabel={t("admin.common.cancel")}
          busy={busy}
          onConfirm={end}
          onClose={() => setEnding(null)}
        />
      )}
    </div>
  );
}

export default AdminAnnouncementsPage;
