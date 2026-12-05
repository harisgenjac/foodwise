import { useId, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import type { LucideIcon } from "lucide-react";
import { Building2, Info, KeyRound, Lock, Mail, ShieldCheck, Store, UserPlus, UtensilsCrossed } from "lucide-react";
import api, { apiErrorMessage } from "../../api/axios.js";
import PageHeader from "../../components/common/PageHeader.js";
import SignInMethodPicker, { type SignInMethod } from "../../components/form/SignInMethodPicker.js";
import { CardField, FormCard, cardFieldProps, cardInputClass } from "../../components/form/FormCard.js";
import { FOCUS_RING } from "../../components/form/cardFormStyles.js";
import RequiredHint from "../../components/form/RequiredHint.js";
import { useFormValidation } from "../../hooks/useFormValidation.js";
import { isBlank, REQUIRED } from "../../utils/validation.js";
import { CREATABLE_ROLES } from "../../utils/admin.js";
import type { Role } from "../../types/index.js";

const ROLE_ICONS: Record<Role, LucideIcon> = {
  STORE: Store,
  RESTAURANT: UtensilsCrossed,
  ADMIN: ShieldCheck,
  COMPANY: Building2,
};

// The admin enters only the account type, the email and how the user gets in; the user fills in
// the rest of the profile after the first login.
function AdminCreateUserPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [role, setRole] = useState<Role>("STORE");
  const [email, setEmail] = useState("");
  const [method, setMethod] = useState<SignInMethod>("INVITE");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const idPrefix = useId();
  const { formRef, errorFor, blur, validate } = useFormValidation({
    email: isBlank(email) ? REQUIRED : undefined,
    password: method === "INVITE" || password ? undefined : REQUIRED,
  });

  const roles = t("admin.roles", { returnObjects: true }) as Record<string, string>;
  const descriptions = t("admin.createUser.roleDescriptions", { returnObjects: true }) as Record<string, string>;

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving || !validate()) return;
    setSaving(true);
    try {
      const response = await api.post(
        "/admin/users",
        method === "INVITE" ? { role, email, method } : { role, email, method, password },
      );
      toast.success(t(method === "INVITE" ? "admin.createUser.successInvite" : "admin.createUser.success"));
      navigate(`/admin/users/${response.data.user.id}`);
    } catch (err) {
      const message = apiErrorMessage(err);
      toast.error(message || t("admin.createUser.error"));
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl pb-16">
      <PageHeader icon={UserPlus} title={t("admin.createUser.title")} subtitle={t("admin.createUser.subtitle")} />

      <form
        ref={formRef}
        noValidate
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px]"
      >
        <div className="flex min-w-0 flex-col gap-5">
          <FormCard icon={ShieldCheck} title={t("admin.createUser.roleSection")} required>
            <div
              role="radiogroup"
              aria-label={t("admin.createUser.roleSection")}
              aria-required="true"
              className="grid grid-cols-1 gap-3 sm:grid-cols-3"
            >
              {CREATABLE_ROLES.map((code) => {
                const Icon = ROLE_ICONS[code];
                const selected = role === code;
                return (
                  <button
                    key={code}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setRole(code)}
                    className={`flex cursor-pointer flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-colors ${FOCUS_RING} ${
                      selected ? "border-brand-800 bg-brand-50" : "border-neutral-200 bg-white hover:border-brand-200 hover:bg-[#F0FDF4]"
                    }`}
                  >
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${selected ? "bg-brand-800 text-white" : "bg-brand-50 text-brand-800"}`}
                    >
                      <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                    </span>
                    <span className="font-extrabold text-neutral-900">{roles[code]}</span>
                    <span className="text-[13px] text-neutral-600">{descriptions[code]}</span>
                  </button>
                );
              })}
            </div>
          </FormCard>

          <FormCard icon={KeyRound} title={t("admin.createUser.credentialsSection")}>
            <CardField id={`${idPrefix}-email`} label={t("admin.createUser.email")} icon={Mail} required error={errorFor("email")}>
              <input
                {...cardFieldProps(`${idPrefix}-email`, { required: true, error: errorFor("email") })}
                type="email"
                autoComplete="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={blur("email")}
                className={cardInputClass({ error: errorFor("email"), icon: true })}
              />
            </CardField>

            <SignInMethodPicker value={method} onChange={setMethod} />

            {method === "PASSWORD" && (
              <div>
                <CardField id={`${idPrefix}-password`} label={t("admin.createUser.password")} icon={Lock} required error={errorFor("password")}>
                  <input
                    {...cardFieldProps(`${idPrefix}-password`, { required: true, error: errorFor("password") })}
                    type="text"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onBlur={blur("password")}
                    className={cardInputClass({ error: errorFor("password"), icon: true })}
                  />
                </CardField>
                <p className="mt-1.5 text-[13px] text-neutral-600">{t("admin.createUser.passwordHint")}</p>
              </div>
            )}
          </FormCard>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-22 lg:self-start">
          <section className="flex flex-col gap-2 rounded-[20px] border border-brand-100 bg-brand-50 px-5 py-[18px] text-brand-900">
            <h2 className="flex items-center gap-2 text-[15px] font-extrabold">
              <Info className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              {t("admin.createUser.infoTitle")}
            </h2>
            <p className="text-[13px] leading-relaxed">
              {t(method === "INVITE" ? "admin.createUser.infoTextInvite" : "admin.createUser.infoText")}
            </p>
          </section>
          <button
            type="submit"
            disabled={saving}
            className={`flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-brand-800 text-base font-extrabold text-white shadow-sm shadow-brand-800/20 transition-colors hover:bg-brand-900 disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`}
          >
            <UserPlus className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            {t("admin.createUser.submit")}
          </button>
          <RequiredHint className="-mt-1 text-center" />
          <Link
            to="/admin/users"
            className={`mx-auto inline-flex h-11 items-center rounded-full px-5 text-sm font-bold text-neutral-800 transition-colors hover:bg-neutral-100 ${FOCUS_RING}`}
          >
            {t("admin.common.cancel")}
          </Link>
        </aside>
      </form>
    </div>
  );
}

export default AdminCreateUserPage;
