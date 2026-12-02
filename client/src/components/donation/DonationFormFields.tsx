import { useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { FileText, Gift, HandCoins, Heart, ImageIcon, Package, UtensilsCrossed } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import ChoiceCard from "../cart/ChoiceCard.js";
import FieldError from "../form/FieldError.js";
import { requiredMark } from "../form/FormField.js";
import DateInput from "../form/DateInput.js";
import ProductImagePicker from "../product/ProductImagePicker.js";
import { useDonationLabels } from "../../hooks/useDonationLabels.js";
import { ALLERGENS, MEAL_CATEGORY, SERVING_TEMPERATURES, getDonationImage } from "../../utils/donations.js";
import { dateInDays } from "../../utils/expiry.js";
import { DONATION_CARD, DONATION_INPUT, DONATION_LABEL, allergenPill, choicePill } from "./donationStyles.js";
import type { DonationField } from "../../utils/donations.js";
import type { DonationFormValues, DonationType } from "../../types/index.js";

const EXPIRY_SHORTCUTS = [0, 1, 3, 7];
// The text fields with a red asterisk (the price only shows for a paid donation).
const REQUIRED_INPUTS: DonationField[] = ["name", "quantity", "unit", "original_price", "donation_price"];
const TYPE_ICONS: Record<DonationType, LucideIcon> = { FREE: Gift, SPONSORED: HandCoins };

interface DonationFormFieldsProps {
  values: DonationFormValues;
  onChange: <K extends keyof DonationFormValues>(field: K, value: DonationFormValues[K]) => void;
  minExpiryDate?: string | undefined;
  // From useFormValidation: the translated error of a field, and its blur handler.
  errorFor?: (field: DonationField) => string | undefined;
  onBlur?: (field: DonationField) => () => void;
}

// One card of the form: the icon tile, the title (an h2) and an optional line under it.
function Section({
  icon: Icon,
  title,
  description,
  testId,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <section data-testid={testId} className={`flex flex-col gap-4 px-4 py-5 sm:px-6 sm:py-[22px] ${DONATION_CARD}`}>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-800">
          <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <div className="min-w-0 pt-2">
          <h2 className="text-[17px] font-extrabold leading-tight text-neutral-900">
            {title}
          </h2>
          {description && <p className="mt-0.5 text-[13px] text-neutral-600">{description}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

// A labelled text field or select; a red asterisk for a required one, its error under it.
function Field({
  id,
  label,
  required = false,
  error,
  hint,
  suffix,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string | undefined;
  hint?: string;
  suffix?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className={`${DONATION_LABEL} ${required ? requiredMark : ""}`}>
        {label}
      </label>
      <span className="relative block">
        {children}
        {suffix && (
          <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm font-semibold text-neutral-600">
            {suffix}
          </span>
        )}
      </span>
      {hint && <p className="mt-1 text-xs text-neutral-600">{hint}</p>}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

// A group of pills with a visible label (category, allergens, serving, the "najkasnije" shortcuts).
function PillGroup({
  label,
  required = false,
  error,
  errorId,
  onBlur,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string | undefined;
  errorId?: string;
  // Called when focus leaves the group (not when it moves between its pills).
  onBlur?: () => void;
  children: ReactNode;
}) {
  const labelId = useId();
  return (
    <div>
      <div id={labelId} className={`mb-2 text-sm font-semibold text-neutral-900 ${required ? requiredMark : ""}`}>
        {label}
      </div>
      <div
        role="group"
        aria-labelledby={labelId}
        aria-describedby={error ? errorId : undefined}
        data-invalid={error ? true : undefined}
        onBlur={(e) => {
          if (onBlur && !e.currentTarget.contains(e.relatedTarget)) onBlur();
        }}
        className={`flex flex-wrap gap-2 ${error ? "-m-1 rounded-[26px] p-1 ring-2 ring-danger-300" : ""}`}
      >
        {children}
      </div>
      {errorId && <FieldError id={errorId} message={error} />}
    </div>
  );
}

// The form sections shared by AddDonationPage and EditDonationPage (design/donations/): type,
// basics, image, meal details (meals only) and quantity, value and pickup.
function DonationFormFields({
  values,
  onChange,
  minExpiryDate,
  errorFor = () => undefined,
  onBlur = () => () => {},
}: DonationFormFieldsProps) {
  const { t } = useTranslation();
  const labels = useDonationLabels();
  const idPrefix = useId();
  const id = (field: string) => `${idPrefix}-${field}`;
  const isMeal = values.category === MEAL_CATEGORY;
  const isSponsored = values.donation_type === "SPONSORED";
  const shortcutDates = EXPIRY_SHORTCUTS.map((days) => dateInDays(days));
  // "Drugi datum…" shows the date field; it is on for a date that is not one of the shortcuts.
  const [customDate, setCustomDate] = useState(
    () => values.expiry_date !== "" && !shortcutDates.includes(values.expiry_date),
  );

  const toggleAllergen = (allergen: string) => {
    onChange(
      "allergens",
      values.allergens.includes(allergen)
        ? values.allergens.filter((item) => item !== allergen)
        : [...values.allergens, allergen],
    );
  };

  const inputProps = (field: DonationField) => {
    const error = errorFor(field);
    return {
      id: id(field),
      "aria-invalid": error ? true : undefined,
      "data-invalid": error ? true : undefined,
      "aria-required": REQUIRED_INPUTS.includes(field) ? true : undefined,
      "aria-describedby": error ? `${id(field)}-error` : undefined,
      onBlur: onBlur(field),
    };
  };
  const inputClass = (field: DonationField, extra = "") =>
    `${DONATION_INPUT} ${extra} ${errorFor(field) ? "border-danger-400 focus:border-danger-400 focus:ring-danger-100" : ""}`;

  const shortcutLabel = (days: number) =>
    days === 0
      ? t("donations.card.today")
      : days === 1
        ? t("donations.card.tomorrow")
        : t("donations.form.inDays", { count: days });

  return (
    <>
      <Section icon={Heart} title={t("donations.form.typeSection")} testId="donation-type-section">
        <fieldset>
          <legend className="sr-only">{t("donations.form.typeSection")}</legend>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {(["FREE", "SPONSORED"] as DonationType[]).map((type) => (
              <ChoiceCard
                key={type}
                name={id("donation_type")}
                value={type}
                checked={values.donation_type === type}
                onChange={() => onChange("donation_type", type)}
                icon={TYPE_ICONS[type]}
                title={t(`donations.types.${type}`)}
                subtitle={t(`donations.typeDescriptions.${type}`)}
                testId={`donation-type-${type}`}
              />
            ))}
          </div>
        </fieldset>
      </Section>

      <Section icon={FileText} title={t("donations.form.basicsSection")}>
        <Field id={id("name")} label={t("donations.form.name")} required error={errorFor("name")}>
          <input
            {...inputProps("name")}
            type="text"
            placeholder={t("donations.form.namePlaceholder")}
            value={values.name}
            onChange={(e) => onChange("name", e.target.value)}
            className={inputClass("name")}
          />
        </Field>
        <Field id={id("description")} label={t("donations.form.description")}>
          <textarea
            id={id("description")}
            rows={3}
            placeholder={t("donations.form.descriptionPlaceholder")}
            value={values.description}
            onChange={(e) => onChange("description", e.target.value)}
            className={`${DONATION_INPUT} h-auto min-h-[88px] resize-y py-3`}
          />
        </Field>
        <PillGroup
          label={t("donations.form.category")}
          required
          error={errorFor("category")}
          errorId={`${id("category")}-error`}
          onBlur={onBlur("category")}
        >
          {Object.entries(labels.categories).map(([key, label]) => {
            const selected = values.category === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={selected}
                onClick={() => onChange("category", key)}
                className={choicePill(selected)}
              >
                {label}
              </button>
            );
          })}
        </PillGroup>
      </Section>

      <Section icon={ImageIcon} title={t("donations.form.imageSection")} description={t("donations.form.imageHint")}>
        <ProductImagePicker
          value={values.image_url}
          onChange={(value) => onChange("image_url", value)}
          uploadPath="/donations/images"
          fallbackSrc={getDonationImage(values.category)}
          variant="pill"
        />
      </Section>

      {isMeal && (
        <Section icon={UtensilsCrossed} title={t("donations.form.mealSection")} description={t("donations.form.mealHint")}>
          <PillGroup label={t("donations.form.allergens")}>
            {ALLERGENS.map((allergen) => {
              const selected = values.allergens.includes(allergen);
              return (
                <button
                  key={allergen}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleAllergen(allergen)}
                  className={allergenPill(selected)}
                >
                  {labels.allergens[allergen]}
                </button>
              );
            })}
          </PillGroup>
          <PillGroup label={t("donations.form.temperature")}>
            {["", ...SERVING_TEMPERATURES].map((temperature) => {
              const selected = values.serving_temperature === temperature;
              return (
                <button
                  key={temperature || "none"}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onChange("serving_temperature", temperature)}
                  className={choicePill(selected)}
                >
                  {temperature ? labels.temperatures[temperature] : t("donations.form.noTemperature")}
                </button>
              );
            })}
          </PillGroup>
        </Section>
      )}

      <Section icon={Package} title={t("donations.form.stockSection")}>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Field id={id("quantity")} label={t("donations.form.quantity")} required error={errorFor("quantity")}>
            <input
              {...inputProps("quantity")}
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              placeholder="0"
              value={values.quantity}
              onChange={(e) => onChange("quantity", e.target.value)}
              className={inputClass("quantity")}
            />
          </Field>
          <Field id={id("unit")} label={t("donations.form.unit")} required error={errorFor("unit")}>
            <select
              {...inputProps("unit")}
              value={values.unit}
              onChange={(e) => onChange("unit", e.target.value)}
              className={inputClass("unit", "cursor-pointer")}
            >
              <option value="">{t("product.selectUnit")}</option>
              {Object.entries(labels.units).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            id={id("original_price")}
            label={t("donations.form.originalPrice")}
            required
            suffix="KM"
            hint={t("donations.form.priceHint")}
            error={errorFor("original_price")}
          >
            <input
              {...inputProps("original_price")}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              placeholder="0.00"
              value={values.original_price}
              onChange={(e) => onChange("original_price", e.target.value)}
              className={inputClass("original_price", "pr-12")}
            />
          </Field>
          {isSponsored && (
            <Field
              id={id("donation_price")}
              label={t("donations.form.donationPrice")}
              required
              suffix="KM"
              error={errorFor("donation_price")}
            >
              <input
                {...inputProps("donation_price")}
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={values.donation_price}
                onChange={(e) => onChange("donation_price", e.target.value)}
                className={inputClass("donation_price", "pr-12")}
              />
            </Field>
          )}
        </div>

        <PillGroup
          label={t("donations.form.expiryDate")}
          required
          error={customDate ? undefined : errorFor("expiry_date")}
          errorId={`${id("expiry_date")}-error`}
          onBlur={customDate ? undefined : onBlur("expiry_date")}
        >
          {EXPIRY_SHORTCUTS.map((days, index) => {
            const date = shortcutDates[index]!;
            const selected = !customDate && values.expiry_date === date;
            return (
              <button
                key={days}
                type="button"
                aria-pressed={selected}
                // A shortcut before the earliest allowed day (an old donation's edit allows only today on).
                disabled={minExpiryDate !== undefined && date < minExpiryDate}
                onClick={() => {
                  setCustomDate(false);
                  onChange("expiry_date", date);
                }}
                className={`${choicePill(selected)} disabled:cursor-not-allowed disabled:opacity-50`}
              >
                {shortcutLabel(days)}
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={customDate}
            aria-controls={customDate ? id("custom-date") : undefined}
            onClick={() => setCustomDate(true)}
            className={choicePill(customDate)}
          >
            {t("donations.form.otherDate")}
          </button>
        </PillGroup>
        {customDate && (
          <div id={id("custom-date")} className="sm:max-w-[calc(50%-7px)]">
            <DateInput
              label={t("donations.form.customDate")}
              value={values.expiry_date}
              onChange={(value) => onChange("expiry_date", value)}
              min={minExpiryDate}
              required
              error={errorFor("expiry_date")}
              onBlur={onBlur("expiry_date")}
            />
          </div>
        )}

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Field id={id("pickup_from")} label={t("donations.form.pickupFrom")}>
            <input
              id={id("pickup_from")}
              type="time"
              value={values.pickup_from}
              onChange={(e) => onChange("pickup_from", e.target.value)}
              className={DONATION_INPUT}
            />
          </Field>
          <Field id={id("pickup_until")} label={t("donations.form.pickupUntil")} error={errorFor("pickup_until")}>
            <input
              {...inputProps("pickup_until")}
              type="time"
              value={values.pickup_until}
              onChange={(e) => onChange("pickup_until", e.target.value)}
              className={inputClass("pickup_until")}
            />
          </Field>
        </div>
        <p className="-mt-1.5 text-xs text-neutral-600">{t("donations.form.pickupHint")}</p>
      </Section>
    </>
  );
}

export default DonationFormFields;
