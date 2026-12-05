import { useEffect, useId, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { Building2, Eye, Info, KeyRound, Lock, Mail, MapPin, Phone, Store } from "lucide-react";
import api, { apiErrorMessage } from "../../api/axios.js";
import Breadcrumbs from "../../components/Breadcrumbs.js";
import PageHeader from "../../components/common/PageHeader.js";
import { CardField, FormCard, cardFieldProps, cardInputClass } from "../../components/form/FormCard.js";
import { CARD, FOCUS_RING } from "../../components/form/cardFormStyles.js";
import RequiredHint from "../../components/form/RequiredHint.js";
import CitySelect from "../../components/form/CitySelect.js";
import SignInMethodPicker, { type SignInMethod } from "../../components/form/SignInMethodPicker.js";
import ChainLabel from "../../components/store/ChainLabel.js";
import BranchAvatar from "../../components/company/BranchAvatar.js";
import { useFormValidation } from "../../hooks/useFormValidation.js";
import { useCities } from "../../hooks/useCities.js";
import { isBlank, REQUIRED } from "../../utils/validation.js";
import type { Company } from "../../types/index.js";

type Field = "business_name" | "city_id" | "address" | "phone" | "email" | "password";

// "Nova poslovnica" (design/company/company-new-branch.html), in the Dodaj proizvod layout: the
// "Poslovnica" and "Pristup za poslovnicu" cards on the left; on the right (sticky from lg up) the
// preview restaurants see, what happens next, "Kreiraj poslovnicu" and Odustani. The headquarters
// gives the branch's business data and a login: an email and how the staff get in (an invitation
// email by default, or a temporary password). The staff enter their names at the first login. A new
// branch has no logo or description of its own, so restaurants see the company's (in the preview).
function CompanyCreateBranchPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const idPrefix = useId();
  const id = (field: Field) => `${idPrefix}-${field}`;
  const { cities } = useCities();
  const [company, setCompany] = useState<Company | null>(null);
  const [values, setValues] = useState<Record<Field, string>>({
    business_name: "",
    city_id: "",
    address: "",
    phone: "",
    email: "",
    password: "",
  });
  const [method, setMethod] = useState<SignInMethod>("INVITE");
  const [saving, setSaving] = useState(false);
  const { formRef, errorFor, blur, validate } = useFormValidation(
    Object.fromEntries(
      Object.entries(values).map(([field, value]) => [
        field,
        // The password is asked only for a temporary password.
        isBlank(value) && !(field === "password" && method === "INVITE") ? REQUIRED : undefined,
      ]),
    ),
  );

  useEffect(() => {
    api
      .get("/company/me")
      .then((response) => setCompany(response.data.company))
      .catch((err) => console.error("Error loading company:", err));
  }, []);

  const set = (field: Field) => (value: string) => setValues((current) => ({ ...current, [field]: value }));

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving || !validate()) return;
    setSaving(true);
    try {
      const { password, ...fields } = values;
      const response = await api.post("/company/branches", {
        ...fields,
        city_id: Number(values.city_id),
        method,
        ...(method === "PASSWORD" ? { password } : {}),
      });
      toast.success(response.data.message);
      navigate(`/company/branches/${response.data.branch.id}`);
    } catch (err) {
      const message = apiErrorMessage(err);
      toast.error(message || t("company.createBranch.error"));
      setSaving(false);
    }
  };

  const textField = (field: Field, label: string, icon: typeof Store, placeholder?: string, type = "text") => (
    <CardField id={id(field)} label={label} icon={icon} required error={errorFor(field)}>
      <input
        {...cardFieldProps(id(field), { required: true, error: errorFor(field) })}
        type={type}
        value={values[field]}
        placeholder={placeholder}
        autoComplete={field === "password" ? "new-password" : field === "email" ? "off" : undefined}
        onChange={(e) => set(field)(e.target.value)}
        onBlur={blur(field)}
        className={cardInputClass({ error: errorFor(field), icon: true })}
      />
    </CardField>
  );

  const cityName = cities.find((city) => String(city.id) === values.city_id)?.name;
  const previewName = values.business_name.trim() || t("company.createBranch.previewName");

  return (
    <div className="mx-auto max-w-[1136px] pb-16 font-jakarta text-neutral-900">
      <Breadcrumbs
        className="mb-4"
        items={[{ label: t("sidebar.companyBranches"), to: "/company/branches" }, { label: t("company.createBranch.title") }]}
      />
      <PageHeader icon={Store} title={t("company.createBranch.title")} subtitle={t("company.createBranch.subtitle")} />

      <form
        ref={formRef}
        noValidate
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px]"
      >
        <div className="flex min-w-0 flex-col gap-5">
          <FormCard icon={Store} title={t("company.createBranch.businessSection")}>
            {textField("business_name", t("company.createBranch.name"), Building2, t("company.createBranch.namePlaceholder"))}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <CardField id={id("city_id")} label={t("cities.label")} icon={MapPin} required error={errorFor("city_id")}>
                <CitySelect
                  {...cardFieldProps(id("city_id"), { required: true, error: errorFor("city_id") })}
                  value={values.city_id}
                  onChange={set("city_id")}
                  emptyLabel={t("cities.choose")}
                  onBlur={blur("city_id")}
                  className={cardInputClass({ error: errorFor("city_id"), icon: true })}
                />
              </CardField>
              {textField("phone", t("user.phone"), Phone, t("company.createBranch.phonePlaceholder"), "tel")}
            </div>
            {textField("address", t("user.address"), MapPin, t("company.createBranch.addressPlaceholder"))}
          </FormCard>

          <FormCard icon={KeyRound} title={t("company.createBranch.loginSection")}>
            {textField("email", t("company.createBranch.email"), Mail, t("company.createBranch.emailPlaceholder"), "email")}
            <SignInMethodPicker
              value={method}
              onChange={setMethod}
              legend={t("company.createBranch.methodLegend")}
              textKey="company.createBranch.methods"
            />
            {method === "PASSWORD" && (
              <div>
                {textField("password", t("company.createBranch.password"), Lock)}
                <p className="mt-1.5 text-[13px] text-neutral-600">{t("company.createBranch.passwordHint")}</p>
              </div>
            )}
          </FormCard>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-22 lg:self-start">
          <section className={`flex flex-col gap-3.5 p-5 ${CARD}`} aria-labelledby={`${idPrefix}-preview`}>
            <div>
              <h2 id={`${idPrefix}-preview`} className="flex items-center gap-2 text-base font-extrabold">
                <Eye className="h-4 w-4 text-brand-800" strokeWidth={2} aria-hidden="true" />
                {t("company.createBranch.previewTitle")}
              </h2>
              <p className="mt-0.5 text-[13px] text-neutral-600">{t("company.createBranch.preview")}</p>
            </div>
            <div inert data-testid="branch-preview" className="flex items-center gap-3 rounded-2xl bg-[#FAFAF7] p-3.5">
              <BranchAvatar
                id={company?.id ?? 0}
                name={values.business_name.trim() || company?.name || previewName}
                logoUrl={company?.logo_url ?? null}
                className="h-[52px] w-[52px] shrink-0 rounded-xl text-lg"
              />
              <div className="min-w-0 space-y-1">
                <p className="truncate text-base font-extrabold">{previewName}</p>
                {cityName && (
                  <p className="flex items-center gap-1 text-xs text-neutral-600">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {cityName}
                  </p>
                )}
                <ChainLabel company={company?.name} />
              </div>
            </div>
          </section>

          <section
            data-testid="branch-next-steps"
            aria-labelledby={`${idPrefix}-next`}
            className="flex flex-col gap-2 rounded-[20px] border border-brand-100 bg-brand-50 px-5 py-[18px] text-brand-900"
          >
            <h2 id={`${idPrefix}-next`} className="flex items-center gap-2 text-[15px] font-extrabold">
              <Info className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              {t("company.createBranch.infoTitle")}
            </h2>
            <p className="text-[13px] leading-relaxed">
              {t(method === "INVITE" ? "company.createBranch.infoTextInvite" : "company.createBranch.infoText")}
            </p>
          </section>

          <button
            type="submit"
            disabled={saving}
            className={`flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-brand-800 text-base font-extrabold text-white shadow-sm shadow-brand-800/20 transition-colors hover:bg-brand-900 disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`}
          >
            <Store className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            {t("company.createBranch.submit")}
          </button>
          <RequiredHint className="-mt-1 text-center" />
          <Link
            to="/company/branches"
            className={`mx-auto inline-flex h-11 items-center rounded-full px-5 text-sm font-bold text-neutral-800 transition-colors hover:bg-neutral-100 ${FOCUS_RING}`}
          >
            {t("admin.common.cancel")}
          </Link>
        </aside>
      </form>
    </div>
  );
}

export default CompanyCreateBranchPage;
