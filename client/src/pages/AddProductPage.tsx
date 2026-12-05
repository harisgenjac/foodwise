import { useEffect, useId, useState } from "react";
import api, { apiErrorMessage } from "../api/axios.js";
import axios from "axios";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { Package } from "lucide-react";
import ProductFormFields, { EMPTY_PRODUCT_FORM, validateProductForm } from "../components/product/ProductFormFields.js";
import RequiredHint from "../components/form/RequiredHint.js";
import { useFormValidation } from "../hooks/useFormValidation.js";
import ProductPreview from "../components/product/ProductPreview.js";
import QuickEntryCard from "../components/product/QuickEntryCard.js";
import { Switch } from "../components/businessProfile/ui.js";
import { CARD, FOCUS_RING } from "../components/form/cardFormStyles.js";
import { dateInDays, daysFromToday, toDateInput } from "../utils/expiry.js";
import type { ProductFormValues, ProductTemplate } from "../types/index.js";
import InsufficientCreditsNotice from "../components/credits/InsufficientCreditsNotice.js";
import CreditHint from "../components/credits/CreditHint.js";
import { getCreditError, type CreditError } from "../utils/credits.js";

function AddProductPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState<ProductFormValues>(EMPTY_PRODUCT_FORM);
  const [creditError, setCreditError] = useState<CreditError | null>(null);
  const [saving, setSaving] = useState(false);
  const [templates, setTemplates] = useState<ProductTemplate[] | null>(null);
  const [appliedTemplateId, setAppliedTemplateId] = useState<number | null>(null);
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);
  const { t } = useTranslation();
  const switchId = useId();
  const switchHintId = useId();
  const { formRef, errorFor, blur, validate, reset } = useFormValidation(validateProductForm(form));

  useEffect(() => {
    const fetchTemplates = async () => {
      try {
        const response = await api.get("/product-templates");
        setTemplates(response.data.templates);
      } catch (err) {
        console.error("Error fetching templates:", err);
        setTemplates([]);
      }
    };
    fetchTemplates();
  }, []);

  const updateField = (field: keyof ProductFormValues, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const clearForm = () => {
    setForm(EMPTY_PRODUCT_FORM);
    setAppliedTemplateId(null);
    reset();
  };

  // Clicking the template that is already applied deselects it and empties the form.
  const applyTemplate = (template: ProductTemplate) => {
    if (appliedTemplateId === template.id) {
      clearForm();
      return;
    }
    setForm({
      name: template.name,
      description: template.description ?? "",
      category: template.category,
      unit: template.unit,
      original_price: template.original_price ?? "",
      discounted_price: template.discounted_price ?? "",
      quantity: template.quantity ?? "",
      expiry_date: template.shelf_life_days !== null ? dateInDays(template.shelf_life_days) : "",
      image_url: template.image_url ?? "",
    });
    setAppliedTemplateId(template.id);
    reset();
    toast.success(t("templates.applied", { name: template.name }));
  };

  const deleteTemplate = async (template: ProductTemplate) => {
    try {
      await api.delete(`/product-templates/${template.id}`);
      setTemplates((current) => (current ?? []).filter((item) => item.id !== template.id));
      if (appliedTemplateId === template.id) setAppliedTemplateId(null);
      toast.success(t("templates.deleted"));
    } catch (err) {
      const message = apiErrorMessage(err);
      toast.error(message || t("templates.deleteError"));
    }
  };

  // Runs after the product is created; a failure here must not undo or hide that success.
  const saveTemplate = async () => {
    try {
      const response = await api.post("/product-templates", {
        name: form.name,
        description: form.description,
        category: form.category,
        unit: form.unit,
        original_price: form.original_price,
        discounted_price: form.discounted_price,
        quantity: form.quantity,
        shelf_life_days: Math.max(0, daysFromToday(form.expiry_date)),
        image_url: form.image_url || null,
      });
      const saved: ProductTemplate = response.data.template;
      setTemplates((current) => [saved, ...(current ?? []).filter((item) => item.id !== saved.id)]);
      toast.success(t("templates.saved"));
    } catch (err) {
      console.error("Error saving template:", err);
      toast.error(t("templates.saveError"));
    }
  };

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validate()) return;
    setSaving(true);
    setCreditError(null);
    try {
      const response = await api.post("/products", { ...form, image_url: form.image_url || null });
      const productId: number | undefined = response.data?.product?.id;
      toast.success(t("product.addedSuccess"));
      if (saveAsTemplate) {
        await saveTemplate();
      }
      // The new product's details (My products if the answer has no id).
      navigate(productId ? `/products/${productId}` : "/my-products");
    } catch (err) {
      const credits = getCreditError(err);
      if (credits) {
        setCreditError(credits);
        return;
      }
      const message = apiErrorMessage(err);
      toast.error(message || t("product.addError"));
    } finally {
      setSaving(false);
    }
  };

  const templateExists = (templates ?? []).some(
    (template) => template.name.trim().toLowerCase() === form.name.trim().toLowerCase(),
  );

  return (
    // The store's pages' width and font (design/add-product/): the form on the left, the sticky
    // preview, the template switch and the buttons on the right from lg up.
    <div className="mx-auto max-w-[1136px] pb-16 font-jakarta text-neutral-900">
      <div className="mb-6 flex items-start gap-4">
        <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-800">
          <Package className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h1 className="text-[26px] leading-tight font-extrabold tracking-[-0.02em] sm:text-[30px]">{t("product.addTitle")}</h1>
          <p className="mt-1 text-[15px] text-neutral-600">{t("product.addSubtitle")}</p>
        </div>
      </div>

      {creditError && <InsufficientCreditsNotice error={creditError} className="mb-6" />}

      <form ref={formRef} noValidate onSubmit={handleSubmit} className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          <QuickEntryCard
            templates={templates}
            appliedTemplateId={appliedTemplateId}
            onApply={applyTemplate}
            onDelete={deleteTemplate}
          />

          <ProductFormFields
            values={form}
            onChange={updateField}
            minExpiryDate={toDateInput(new Date())}
            errorFor={errorFor}
            onBlur={blur}
          />
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-22 lg:self-start">
          <ProductPreview values={form} />

          <div className={`flex items-start gap-3 px-4 py-3.5 ${CARD}`}>
            <Switch
              id={switchId}
              checked={saveAsTemplate}
              onChange={setSaveAsTemplate}
              label={templateExists ? t("templates.updateToggle") : t("templates.saveToggle")}
              describedBy={switchHintId}
              testId="save-as-template"
            />
            <div className="min-w-0 pt-1">
              <label htmlFor={switchId} className="block cursor-pointer text-[15px] font-bold">
                {templateExists ? t("templates.updateToggle") : t("templates.saveToggle")}
              </label>
              <p id={switchHintId} className="mt-0.5 text-[13px] leading-snug text-neutral-600">
                {t("templates.saveHint")}
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className={`flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-brand-800 text-base font-bold text-white shadow-sm shadow-brand-800/20 transition-colors hover:bg-brand-900 disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`}
          >
            <Package className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            {t("product.addButton")}
          </button>
          <div className="-mt-1 flex flex-col items-center gap-1 text-center">
            <CreditHint className="justify-center" />
            <RequiredHint />
          </div>
          <Link
            to="/my-products"
            className={`mx-auto inline-flex h-11 items-center rounded-full px-5 text-[15px] font-bold text-neutral-900 transition-colors hover:bg-neutral-100 ${FOCUS_RING}`}
          >
            {t("product.cancel")}
          </Link>
        </aside>
      </form>
    </div>
  );
}

export default AddProductPage;
