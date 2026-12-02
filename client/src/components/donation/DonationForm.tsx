import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Eye, Info } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Breadcrumbs from "../Breadcrumbs.js";
import DonationFormFields from "./DonationFormFields.js";
import DonationCard from "./DonationCard.js";
import { DONATION_CARD, FOCUS_RING } from "./donationStyles.js";
import RequiredHint from "../form/RequiredHint.js";
import { useFormValidation } from "../../hooks/useFormValidation.js";
import { validateDonationForm } from "../../utils/donations.js";
import type { DonationFormValues, DonationOffer } from "../../types/index.js";

interface DonationFormProps {
  title: string;
  subtitle: string;
  // The last breadcrumb: "Nova donacija", or the donation's name when editing.
  breadcrumb: string;
  submitIcon: LucideIcon;
  initialValues: DonationFormValues;
  submitLabel: string;
  minExpiryDate?: string | undefined;
  // Sends the request and shows its own success or error toast.
  onSubmit: (values: DonationFormValues) => Promise<void>;
}

// The donation form shared by AddDonationPage and EditDonationPage (design/donations/): the
// breadcrumbs, the title, the form sections on the left and, on the right (under the form below
// lg), the sticky live preview, the note on who sees donations and the buttons.
function DonationForm({
  title,
  subtitle,
  breadcrumb,
  submitIcon: SubmitIcon,
  initialValues,
  submitLabel,
  minExpiryDate,
  onSubmit,
}: DonationFormProps) {
  const { t } = useTranslation();
  const [form, setForm] = useState<DonationFormValues>(initialValues);
  const [saving, setSaving] = useState(false);
  const { formRef, errorFor, blur, validate } = useFormValidation(validateDonationForm(form));

  const updateField = <K extends keyof DonationFormValues>(field: K, value: DonationFormValues[K]) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving || !validate()) return;
    setSaving(true);
    await onSubmit(form);
    setSaving(false);
  };

  const isMeal = form.category === "Meals";
  const preview: DonationOffer = {
    id: 0,
    donor_id: 0,
    source_product_id: null,
    donation_type: form.donation_type,
    name: form.name,
    description: form.description || null,
    category: form.category,
    quantity: form.quantity,
    unit: form.unit,
    original_price: form.original_price || "0",
    donation_price: form.donation_price || "0",
    expiry_date: form.expiry_date,
    pickup_from: form.pickup_from || null,
    pickup_until: form.pickup_until || null,
    allergens: isMeal ? form.allergens : [],
    serving_temperature:
      isMeal && form.serving_temperature ? (form.serving_temperature as DonationOffer["serving_temperature"]) : null,
    image_url: form.image_url || null,
    status: "Available",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  return (
    <div className="mx-auto flex max-w-[1120px] flex-col gap-6 pb-16 font-jakarta text-neutral-900">
      <Breadcrumbs items={[{ label: t("donations.title"), to: "/donate-food" }, { label: breadcrumb }]} />
      <div>
        <h1 className="text-[28px] font-extrabold tracking-[-0.02em]">{title}</h1>
        <p className="mt-1 text-[15px] text-neutral-600">{subtitle}</p>
      </div>

      <form
        ref={formRef}
        noValidate
        onSubmit={handleSubmit}
        className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3"
      >
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-2">
          <DonationFormFields
            values={form}
            onChange={updateField}
            minExpiryDate={minExpiryDate}
            errorFor={errorFor}
            onBlur={blur}
          />
        </div>

        <aside className="flex flex-col gap-3.5 lg:sticky lg:top-6" aria-label={t("donations.form.preview")}>
          {/* A white frame around the preview, as on Add product. */}
          <section className={`p-4 ${DONATION_CARD}`}>
            <h2 className="mb-3 flex items-center gap-2 text-[15px] font-extrabold text-neutral-900">
              <Eye className="h-4 w-4 text-brand-800" aria-hidden="true" />
              {t("donations.form.preview")}
            </h2>
            {/* The preview is a picture of the card, so it is left out of the tab order and the screen reader. */}
            <div data-testid="donation-preview" inert aria-hidden="true">
              <DonationCard donation={preview} compact />
            </div>
          </section>
          <p className="flex gap-2 text-[13px] text-neutral-600">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-800" aria-hidden="true" />
            {t("donations.form.visibilityNote")}
          </p>
          <button
            type="submit"
            disabled={saving}
            className={`flex h-[52px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-full bg-brand-800 text-base font-extrabold text-white transition-colors hover:bg-brand-900 disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`}
          >
            <SubmitIcon className="h-5 w-5" aria-hidden="true" />
            {submitLabel}
          </button>
          <Link
            to="/donate-food"
            className={`flex h-12 w-full items-center justify-center rounded-full border border-neutral-200 bg-white text-[15px] font-bold text-neutral-700 transition-colors hover:bg-neutral-50 ${FOCUS_RING}`}
          >
            {t("donations.form.cancel")}
          </Link>
          <RequiredHint className="text-center" />
        </aside>
      </form>
    </div>
  );
}

export default DonationForm;
