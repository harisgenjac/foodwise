import { useId } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircle, FileText, ImageIcon, Lock, Package, Scale, Tag } from "lucide-react";
import { CardField, FormCard, cardFieldProps, cardInputClass } from "../form/FormCard.js";
import { FOCUS_RING, cardRequiredMark } from "../form/cardFormStyles.js";
import DateInput from "../form/DateInput.js";
import DecimalInput from "../form/DecimalInput.js";
import FieldError from "../form/FieldError.js";
import ProductImagePicker from "./ProductImagePicker.js";
import { isBlank, REQUIRED, type FieldErrors } from "../../utils/validation.js";
import { getCategoryIcon, getCategoryTint } from "../../utils/categoryIcons.js";
import { dateInDays } from "../../utils/expiry.js";
import { formatNumber } from "../../utils/numbers.js";
import type { ProductFormValues } from "../../types/index.js";

const EXPIRY_SHORTCUTS = [0, 1, 3, 7];

export const EMPTY_PRODUCT_FORM: ProductFormValues = {
  name: "",
  description: "",
  category: "",
  original_price: "",
  discounted_price: "",
  quantity: "",
  unit: "",
  expiry_date: "",
  image_url: "",
};

type ProductField = keyof ProductFormValues;

// Every field but the description and the image is required (the server checks the values too).
export const validateProductForm = (form: ProductFormValues): FieldErrors<ProductField> => {
  const errors: FieldErrors<ProductField> = {};
  for (const field of Object.keys(form) as ProductField[]) {
    if (field !== "description" && field !== "image_url" && isBlank(form[field] ?? "")) errors[field] = REQUIRED;
  }
  return errors;
};

interface ProductFormFieldsProps {
  values: ProductFormValues;
  onChange: (field: keyof ProductFormValues, value: string) => void;
  // Lower bound for the expiry date input.
  minExpiryDate?: string | undefined;
  // Editing a published product: quantity and expiry date are shown but cannot be changed.
  stockLocked?: boolean;
  // From useFormValidation: the translated error of a field, and its blur handler.
  errorFor?: (field: ProductField) => string | undefined;
  onBlur?: (field: ProductField) => () => void;
}

const LOCKED = "disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-500";

// The form cards shared by AddProductPage and EditProductPage (design/add-product/): basics (name,
// description, category), image, price, and quantity with the expiry date. Prices and the quantity
// show the language's decimal separator (DecimalInput), the date is dd.mm.yyyy. (DateInput "card").
function ProductFormFields({
  values,
  onChange,
  minExpiryDate,
  stockLocked = false,
  errorFor = () => undefined,
  onBlur = () => () => {},
}: ProductFormFieldsProps) {
  const { t, i18n } = useTranslation();
  const idPrefix = useId();
  const id = (field: string) => `${idPrefix}-${field}`;
  const categoryLabelId = useId();
  const categories = t("categories", { returnObjects: true }) as Record<string, string>;
  const units = t("units", { returnObjects: true }) as Record<string, string>;
  const pricePlaceholder = formatNumber(0, i18n.language, 2);

  const original = Number(values.original_price);
  const discounted = Number(values.discounted_price);
  const hasPrices = original > 0 && discounted > 0;
  const discountPercent = hasPrices && discounted < original
    ? Math.round((1 - discounted / original) * 100)
    : null;
  const categoryError = errorFor("category");

  const field = (name: ProductField, required = true) => ({
    ...cardFieldProps(id(name), { required, error: errorFor(name) }),
    onBlur: onBlur(name),
  });

  return (
    <>
      <FormCard icon={FileText} title={t("product.basicsSection")}>
        <CardField id={id("name")} label={t("product.name")} icon={Package} required error={errorFor("name")}>
          <input
            {...field("name")}
            type="text"
            placeholder={t("product.namePlaceholder")}
            value={values.name}
            onChange={(e) => onChange("name", e.target.value)}
            className={cardInputClass({ error: errorFor("name"), icon: true })}
          />
        </CardField>
        <CardField id={id("description")} label={t("product.description")}>
          <textarea
            id={id("description")}
            rows={3}
            placeholder={t("product.descriptionPlaceholder")}
            value={values.description}
            onChange={(e) => onChange("description", e.target.value)}
            className={cardInputClass({ extra: "h-auto min-h-[88px] resize-y py-3" })}
          />
        </CardField>

        <div>
          <span id={categoryLabelId} className={`mb-2 block text-sm font-semibold text-neutral-900 ${cardRequiredMark}`}>
            {t("product.category")}
          </span>
          <div
            role="group"
            aria-labelledby={categoryLabelId}
            aria-describedby={categoryError ? `${id("category")}-error` : undefined}
            data-invalid={categoryError ? true : undefined}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) onBlur("category")();
            }}
            className={`grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:grid-cols-3 ${
              categoryError ? "-m-1 rounded-2xl p-1 ring-2 ring-danger-300" : ""
            }`}
          >
            {Object.entries(categories).map(([key, label]) => {
              const Icon = getCategoryIcon(key);
              const selected = values.category === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onChange("category", key)}
                  aria-pressed={selected}
                  className={`flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-sm font-bold text-neutral-900 transition-colors ${FOCUS_RING} ${
                    selected
                      ? "border-brand-800 bg-brand-50 shadow-[inset_0_0_0_1px_var(--color-brand-800)]"
                      : "border-neutral-200 bg-white hover:border-brand-200 hover:bg-brand-50/50"
                  }`}
                >
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${getCategoryTint(key)}`}>
                    <Icon className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 break-words leading-tight">{label}</span>
                </button>
              );
            })}
          </div>
          <FieldError id={`${id("category")}-error`} message={categoryError} />
        </div>
      </FormCard>

      <FormCard icon={ImageIcon} title={t("productImage.title")} description={t("productImage.hint")}>
        <ProductImagePicker value={values.image_url} onChange={(value) => onChange("image_url", value)} variant="pill" />
      </FormCard>

      <FormCard icon={Tag} title={t("product.priceSection")}>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <CardField
            id={id("original_price")}
            label={t("product.originalPrice")}
            icon={Tag}
            suffix="KM"
            required
            error={errorFor("original_price")}
          >
            <DecimalInput
              {...field("original_price")}
              placeholder={pricePlaceholder}
              value={values.original_price}
              onChange={(value) => onChange("original_price", value)}
              className={cardInputClass({ error: errorFor("original_price"), icon: true, suffix: true })}
            />
          </CardField>
          <CardField
            id={id("discounted_price")}
            label={t("product.discountedPrice")}
            icon={Tag}
            suffix="KM"
            required
            error={errorFor("discounted_price")}
          >
            <DecimalInput
              {...field("discounted_price")}
              placeholder={pricePlaceholder}
              value={values.discounted_price}
              onChange={(value) => onChange("discounted_price", value)}
              className={cardInputClass({ error: errorFor("discounted_price"), icon: true, suffix: true })}
            />
          </CardField>
        </div>
        {hasPrices && (
          discountPercent !== null ? (
            <p className="inline-flex w-fit items-center rounded-full bg-accent-100 px-3 py-1 text-sm font-bold text-accent-700">
              {t("product.discountBadge", { percent: discountPercent })}
            </p>
          ) : (
            <p className="flex items-center gap-2 text-sm text-warning-700">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t("product.discountInvalid")}
            </p>
          )
        )}
      </FormCard>

      <FormCard icon={Scale} title={t("product.stockSection")}>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <CardField id={id("quantity")} label={t("product.quantity")} icon={Package} required error={errorFor("quantity")}>
            <DecimalInput
              {...field("quantity")}
              placeholder="0"
              value={values.quantity}
              onChange={(value) => onChange("quantity", value)}
              disabled={stockLocked}
              className={cardInputClass({ error: errorFor("quantity"), icon: true, extra: LOCKED })}
            />
          </CardField>
          <CardField id={id("unit")} label={t("product.unit")} icon={Scale} required error={errorFor("unit")}>
            <select
              {...field("unit")}
              value={values.unit}
              onChange={(e) => onChange("unit", e.target.value)}
              className={cardInputClass({ error: errorFor("unit"), icon: true, extra: "cursor-pointer" })}
            >
              <option value="">{t("product.selectUnit")}</option>
              {Object.entries(units).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </CardField>
        </div>
        <div>
          <DateInput
            variant="card"
            label={t("product.expiryDate")}
            value={values.expiry_date}
            onChange={(value) => onChange("expiry_date", value)}
            min={minExpiryDate}
            required
            error={errorFor("expiry_date")}
            onBlur={onBlur("expiry_date")}
            disabled={stockLocked}
          />
          {stockLocked ? (
            <p className="mt-2 flex items-start gap-2 text-sm text-neutral-600">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {t("product.stockLocked")}
            </p>
          ) : (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {EXPIRY_SHORTCUTS.map((days) => {
                const value = dateInDays(days);
                const selected = values.expiry_date === value;
                return (
                  <button
                    key={days}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onChange("expiry_date", value)}
                    className={`inline-flex h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-bold sm:h-10 transition-colors ${FOCUS_RING} ${
                      selected
                        ? "border-brand-800 bg-brand-800 text-white"
                        : "border-neutral-200 bg-white text-neutral-900 hover:border-brand-200 hover:bg-brand-50"
                    }`}
                  >
                    {days === 0
                      ? t("product.expiresToday")
                      : days === 1
                        ? t("product.expiresTomorrow")
                        : t("product.expiresInDays", { count: days })}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </FormCard>
    </>
  );
}

export default ProductFormFields;
