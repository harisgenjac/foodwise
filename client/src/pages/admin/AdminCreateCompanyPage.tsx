import { useId, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { Building2, Info, KeyRound, Lock, Mail } from "lucide-react";
import api, { apiErrorMessage } from "../../api/axios.js";
import PageHeader from "../../components/common/PageHeader.js";
import { CardField, FormCard, cardFieldProps, cardInputClass } from "../../components/form/FormCard.js";
import { FOCUS_RING } from "../../components/form/cardFormStyles.js";
import RequiredHint from "../../components/form/RequiredHint.js";
import SignInMethodPicker, { type SignInMethod } from "../../components/form/SignInMethodPicker.js";
import { useFormValidation } from "../../hooks/useFormValidation.js";
import { isBlank, REQUIRED } from "../../utils/validation.js";

// The admin creates a company together with its headquarters login: an email and how the
// headquarters gets in, like a new user (an invitation email by default, or a temporary password
// the admin passes on). The headquarters fills in the rest after the first login.
function AdminCreateCompanyPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [method, setMethod] = useState<SignInMethod>("INVITE");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const idPrefix = useId();
  const { formRef, errorFor, blur, validate } = useFormValidation({
    name: isBlank(name) ? REQUIRED : undefined,
    email: isBlank(email) ? REQUIRED : undefined,
    password: method === "INVITE" || password ? undefined : REQUIRED,
  });

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving || !validate()) return;
    setSaving(true);
    try {
      const response = await api.post(
        "/admin/companies",
        method === "INVITE" ? { name, email, method } : { name, email, method, password },
      );
      toast.success(t(method === "INVITE" ? "admin.createCompany.successInvite" : "admin.createCompany.success"));
      navigate(`/admin/companies/${response.data.company.id}`);
    } catch (err) {
      const message = apiErrorMessage(err);
      toast.error(message || t("admin.createCompany.error"));
      setSaving(false);
    }
  };

  // One required text field of a card.
  const field = (
    key: "name" | "email" | "password",
    label: string,
    icon: typeof Mail,
    value: string,
    onChange: (value: string) => void,
    extra: { type?: string; autoComplete?: string; maxLength?: number } = {},
  ) => (
    <CardField id={`${idPrefix}-${key}`} label={label} icon={icon} required error={errorFor(key)}>
      <input
        {...cardFieldProps(`${idPrefix}-${key}`, { required: true, error: errorFor(key) })}
        type={extra.type ?? "text"}
        autoComplete={extra.autoComplete}
        maxLength={extra.maxLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={blur(key)}
        className={cardInputClass({ error: errorFor(key), icon: true })}
      />
    </CardField>
  );

  return (
    <div className="mx-auto max-w-5xl pb-16">
      <PageHeader icon={Building2} title={t("admin.createCompany.title")} subtitle={t("admin.createCompany.subtitle")} />

      <form
        ref={formRef}
        noValidate
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px]"
      >
        <div className="flex min-w-0 flex-col gap-5">
          <FormCard icon={Building2} title={t("admin.createCompany.companySection")}>
            {field("name", t("admin.createCompany.name"), Building2, name, setName, { maxLength: 120 })}
          </FormCard>

          <FormCard icon={KeyRound} title={t("admin.createCompany.loginSection")}>
            {field("email", t("admin.createCompany.email"), Mail, email, setEmail, { type: "email", autoComplete: "off" })}

            <SignInMethodPicker value={method} onChange={setMethod} />

            {method === "PASSWORD" && (
              <div>
                {field("password", t("admin.createCompany.password"), Lock, password, setPassword, { autoComplete: "new-password" })}
                <p className="mt-1.5 text-[13px] text-neutral-600">{t("admin.createUser.passwordHint")}</p>
              </div>
            )}
          </FormCard>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-22 lg:self-start">
          <section className="flex flex-col gap-2 rounded-[20px] border border-brand-100 bg-brand-50 px-5 py-[18px] text-brand-900">
            <h2 className="flex items-center gap-2 text-[15px] font-extrabold">
              <Info className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              {t("admin.createCompany.infoTitle")}
            </h2>
            <p className="text-[13px] leading-relaxed">
              {t(method === "INVITE" ? "admin.createCompany.infoTextInvite" : "admin.createCompany.infoText")}
            </p>
          </section>
          <button
            type="submit"
            disabled={saving}
            className={`flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-brand-800 text-base font-extrabold text-white shadow-sm shadow-brand-800/20 transition-colors hover:bg-brand-900 disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`}
          >
            <Building2 className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            {t("admin.createCompany.submit")}
          </button>
          <RequiredHint className="-mt-1 text-center" />
          <Link
            to="/admin/companies"
            className={`mx-auto inline-flex h-11 items-center rounded-full px-5 text-sm font-bold text-neutral-800 transition-colors hover:bg-neutral-100 ${FOCUS_RING}`}
          >
            {t("admin.common.cancel")}
          </Link>
        </aside>
      </form>
    </div>
  );
}

export default AdminCreateCompanyPage;
