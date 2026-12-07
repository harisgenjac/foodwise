import { useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Building2, Camera, Check, Lock, Save } from "lucide-react";
import api, { apiErrorMessage, assetUrl } from "../../api/axios.js";
import { useAuth } from "../../context/AuthContext.js";
import { LOGO_ACCEPT, useLogoPreview } from "../../hooks/useLogoPreview.js";
import PageHeader from "../../components/common/PageHeader.js";
import TipButton from "../../components/common/TipButton.js";
import BranchAvatar from "../../components/company/BranchAvatar.js";
import { CardField, cardInputClass } from "../../components/form/FormCard.js";
import { CARD, FOCUS_RING } from "../../components/form/cardFormStyles.js";
import LoadingSpinner from "../../components/LoadingSpinner.js";
import LoadErrorState from "../../components/product/LoadErrorState.js";
import type { Company } from "../../types/index.js";

const ROUND_BUTTON = `flex h-12 w-12 cursor-pointer items-center justify-center rounded-full transition-colors disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`;

// "Profil firme" (design/company/company-profile.html), like Moj profil: the round Nazad and Sačuvaj
// buttons, one "Podaci firme" card (the logo with its camera badge, the read-only name, the
// description) and "Sačuvaj izmjene". A new logo is a draft until the save, which uploads it and
// then saves the description. The name is read-only: only an admin changes it.
function CompanyProfilePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const idPrefix = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // A logo whose file is gone (uploads do not survive a restart on the free host) shows the avatar.
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  const { file: logoFile, preview: logoPreview, select: selectLogo, clear: clearLogo } = useLogoPreview();

  useEffect(() => {
    api
      .get("/company/me")
      .then((response) => {
        setCompany(response.data.company);
        setDescription(response.data.company.description ?? "");
      })
      .catch((err) => console.error("Error loading company:", err))
      .finally(() => setLoading(false));
  }, []);

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && !selectLogo(file)) toast.error(t("user.invalidImageType"));
    e.target.value = "";
  };

  const save = async () => {
    if (saving || !company) return;
    setSaving(true);
    try {
      let logoUrl = company.logo_url;
      if (logoFile) {
        const formData = new FormData();
        formData.append("logo", logoFile);
        try {
          const response = await api.post("/company/me/logo", formData, {
            headers: { "Content-Type": "multipart/form-data" },
          });
          logoUrl = response.data.logo_url;
          setCompany((current) => (current ? { ...current, logo_url: logoUrl } : current));
          clearLogo();
          // The header shows the company logo as the avatar.
          refreshUser().catch((err) => console.error("Error refreshing user:", err));
        } catch (err) {
          console.error(err);
          toast.error(apiErrorMessage(err) || t("user.uploadError"));
          return;
        }
      }
      const response = await api.put("/company/me", { description });
      setCompany(response.data.company);
      toast.success(response.data.message);
    } catch (err) {
      console.error("Error updating company:", err);
      toast.error(apiErrorMessage(err) || t("company.profile.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const goBack = () => (window.history.length > 1 ? navigate(-1) : navigate("/dashboard"));

  if (loading) return <LoadingSpinner />;
  if (!company) return <LoadErrorState />;

  const savedLogo = company.logo_url ? assetUrl(company.logo_url) : null;
  const logoSrc = (logoPreview ?? savedLogo) !== failedLogo ? (logoPreview ?? savedLogo) : null;
  const nameHintId = `${idPrefix}-name-hint`;

  return (
    <div className="mx-auto flex max-w-[1136px] flex-col gap-6 pb-16 font-jakarta text-neutral-900">
      <PageHeader
        icon={Building2}
        className=""
        title={t("company.profile.title")}
        subtitle={`${company.name} · ${t("company.profile.subtitle")}`}
      >
        <div className="flex shrink-0 gap-3">
          <TipButton
            label={t("profile.header.back")}
            onClick={goBack}
            className={`${ROUND_BUTTON} border border-neutral-200 bg-white text-neutral-900 hover:bg-neutral-50`}
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </TipButton>
          <TipButton
            label={t("profile.header.save")}
            onClick={save}
            disabled={saving}
            className={`${ROUND_BUTTON} bg-brand-800 text-white hover:bg-brand-900`}
          >
            <Save className="h-5 w-5" aria-hidden="true" />
          </TipButton>
        </div>
      </PageHeader>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="flex flex-col gap-6"
      >
        <section aria-labelledby={`${idPrefix}-title`} className={`${CARD} border-brand-200`}>
          <div className="flex items-center gap-4 px-5 py-5 sm:px-6">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-brand-50 text-brand-800">
              <Building2 className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 id={`${idPrefix}-title`} className="text-lg font-extrabold tracking-[-0.01em]">
                {t("company.profile.companySection")}
              </h2>
              <p className="mt-0.5 text-sm text-neutral-600">{t("company.profile.companySectionHint")}</p>
            </div>
          </div>

          <div className="flex flex-col gap-6 border-t border-[#EEEDEB] px-5 py-6 sm:px-6 sm:py-7 md:flex-row md:gap-8">
            <div className="flex shrink-0 flex-col items-center gap-2 md:items-start">
              <TipButton
                label={t("profile.basic.changeLogo")}
                align="start"
                tip={
                  <>
                    <b className="block text-sm text-brand-800">{t("company.profile.logoTipTitle")}</b>
                    {t("user.tooltipLogoText")}
                  </>
                }
                onClick={() => fileRef.current?.click()}
                data-testid="company-logo-button"
                className={`relative block h-28 w-28 cursor-pointer rounded-3xl ${FOCUS_RING}`}
              >
                {logoSrc ? (
                  <img src={logoSrc} alt="" onError={() => setFailedLogo(logoSrc)} className="h-full w-full rounded-3xl object-cover" />
                ) : (
                  <BranchAvatar id={company.id} name={company.name} className="h-full w-full rounded-3xl text-[34px]" />
                )}
                <span className="absolute -right-2 -bottom-2 flex h-11 w-11 items-center justify-center rounded-full border-[3px] border-white bg-neutral-900 text-white">
                  <Camera className="h-4 w-4" aria-hidden="true" />
                </span>
              </TipButton>
              <input
                ref={fileRef}
                type="file"
                accept={LOGO_ACCEPT}
                onChange={handleLogoChange}
                aria-label={t("company.profile.logoLabel")}
                tabIndex={-1}
                className="sr-only"
              />
              {logoFile && (
                <p data-testid="logo-chosen" className="mt-2 max-w-[9rem] text-center text-xs text-neutral-600 md:text-left">
                  {t("profile.basic.logoChosen")}
                </p>
              )}
            </div>

            <div className="flex min-w-0 flex-1 flex-col gap-5">
              <div>
                <CardField id={`${idPrefix}-name`} label={t("company.profile.name")} icon={Building2}>
                  <input
                    id={`${idPrefix}-name`}
                    type="text"
                    value={company.name}
                    readOnly
                    aria-describedby={nameHintId}
                    className={cardInputClass({ icon: true, extra: "bg-neutral-100 pr-10 text-neutral-600" })}
                  />
                  <Lock className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-neutral-600" aria-hidden="true" />
                </CardField>
                <p id={nameHintId} className="mt-1.5 text-[13px] text-neutral-600">
                  {t("company.profile.nameNote")}
                </p>
              </div>
              <CardField id={`${idPrefix}-description`} label={t("company.profile.description")}>
                <textarea
                  id={`${idPrefix}-description`}
                  value={description}
                  maxLength={1000}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={4}
                  className={cardInputClass({ extra: "h-auto min-h-[104px] resize-y py-3.5" })}
                />
              </CardField>
            </div>
          </div>
        </section>

        <div className="flex justify-center pt-2">
          <button
            type="submit"
            disabled={saving}
            data-testid="company-profile-save"
            className={`inline-flex h-[52px] cursor-pointer items-center gap-2 rounded-full bg-brand-800 px-8 text-base font-extrabold text-white shadow-[0_6px_16px_rgba(22,101,52,0.25)] transition-colors hover:bg-brand-900 disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`}
          >
            <Check className="h-5 w-5" aria-hidden="true" />
            {t("profile.header.save")}
          </button>
        </div>
      </form>
    </div>
  );
}

export default CompanyProfilePage;
