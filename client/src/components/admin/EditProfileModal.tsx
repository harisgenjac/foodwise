import { useId, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import type { LucideIcon } from "lucide-react";
import { AlertCircle, Building2, ChevronDown, MapPin, Phone, Timer, UserRound, UserRoundPen } from "lucide-react";
import api, { apiErrorMessage } from "../../api/axios.js";
import Modal, { ModalBody, ModalFooter, modalFormStyle } from "../product/Modal.js";
import { CardField, cardFieldProps, cardInputClass } from "../form/FormCard.js";
import { CARD_LABEL } from "../form/cardFormStyles.js";
import { Switch } from "../businessProfile/ui.js";
import { DIALOG_BODY, DIALOG_CANCEL, DIALOG_FOOTER, DIALOG_PRIMARY, DIALOG_TEXT, DialogHeading } from "../common/dialog.js";
import RequiredHint from "../form/RequiredHint.js";
import CitySelect from "../form/CitySelect.js";
import { useFormValidation } from "../../hooks/useFormValidation.js";
import { isBlank, REQUIRED } from "../../utils/validation.js";
import { isScheduleValid, type Schedule } from "../../utils/schedule.js";
import WeeklyHoursEditor from "../profile/WeeklyHoursEditor.js";
import LocationPicker from "../profile/LocationPicker.js";
import { useCities } from "../../hooks/useCities.js";
import type { GeoPoint, User } from "../../types/index.js";
import { formatPauseEnd, isPaused, PREPARATION_MINUTES } from "../../utils/orderPause.js";
import { DELIVERY_PROVIDER_NAME } from "../../utils/brand.js";

interface EditProfileModalProps {
  user: User;
  name: string;
  onClose: () => void;
  onSaved: () => void;
}

type ProfileField =
  | "first_name"
  | "last_name"
  | "business_name"
  | "city_id"
  | "phone"
  | "address"
  | "description";

// The admin corrects a user's profile; an admin account has only a name, a company headquarters
// login a name and a phone. The logo stays the user's.
function EditProfileModal({ user, name, onClose, onSaved }: EditProfileModalProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const fieldId = useId();
  const isBusiness = user.role === "STORE" || user.role === "RESTAURANT";
  const isCompany = user.role === "COMPANY";
  const [values, setValues] = useState<Record<ProfileField, string>>({
    first_name: user.first_name ?? "",
    last_name: user.last_name ?? "",
    business_name: user.business_name ?? "",
    city_id: user.city_id ? String(user.city_id) : "",
    phone: user.phone ?? "",
    address: user.address ?? "",
    description: user.description ?? "",
  });
  // Weekly hours, like on the user's own profile (sent once entered).
  const [openingSchedule, setOpeningSchedule] = useState<Schedule | null>(user.opening_schedule ?? null);
  const [pickupSchedule, setPickupSchedule] = useState<Schedule | null>(user.pickup_schedule ?? null);
  // The pin on the map, like on the user's own profile (sent as shown: removing it clears it).
  const [location, setLocation] = useState<GeoPoint | null>(
    user.latitude != null && user.longitude != null ? { latitude: user.latitude, longitude: user.longitude } : null,
  );
  // A store's order settings. The pause is sent only when the admin changes it, so a timed pause
  // keeps its end.
  const wasPaused = isPaused(user);
  const [deliveryEnabled, setDeliveryEnabled] = useState(user.delivery_enabled ?? true);
  const [preparationMinutes, setPreparationMinutes] = useState(user.preparation_minutes ?? 30);
  const [ordersPaused, setOrdersPaused] = useState(wasPaused);
  const { cities } = useCities();
  const city = cities.find((entry) => String(entry.id) === values.city_id);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // Same required fields as the user's own profile form (marked with *).
  const fields: { field: ProfileField; label: string; icon: LucideIcon; wide?: boolean; required?: boolean }[] = [
    { field: "first_name", label: t("admin.userDetails.firstName"), icon: UserRound, required: true },
    { field: "last_name", label: t("admin.userDetails.lastName"), icon: UserRound, required: true },
    ...(isBusiness
      ? [
          { field: "business_name" as const, label: t("admin.userDetails.businessName"), icon: Building2, wide: true, required: true },
          { field: "city_id" as const, label: t("admin.userDetails.city"), icon: MapPin, required: true },
          { field: "phone" as const, label: t("admin.userDetails.phone"), icon: Phone, required: true },
          { field: "address" as const, label: t("admin.userDetails.address"), icon: MapPin, wide: true, required: true },
        ]
      : []),
    ...(isCompany
      ? [{ field: "phone" as const, label: t("admin.userDetails.phone"), icon: Phone, required: true }]
      : []),
  ];

  const { formRef, errorFor, blur, validate } = useFormValidation<ProfileField>(
    Object.fromEntries(
      fields.filter(({ required }) => required).map(({ field }) => [field, isBlank(values[field]) ? REQUIRED : undefined]),
    ),
  );

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving || !validate()) return;
    if (!isScheduleValid(openingSchedule) || !isScheduleValid(pickupSchedule)) {
      setError(t("schedule.invalid"));
      return;
    }
    setSaving(true);
    setError("");
    try {
      const response = await api.put(`/admin/users/${user.id}/profile`, {
        ...values,
        ...(isBusiness && { location }),
        ...(openingSchedule && { opening_schedule: openingSchedule }),
        ...(user.role === "STORE" && pickupSchedule && { pickup_schedule: pickupSchedule }),
        ...(user.role === "STORE" && {
          order_settings: {
            delivery_enabled: deliveryEnabled,
            preparation_minutes: preparationMinutes,
            ...(ordersPaused !== wasPaused && { orders_paused: ordersPaused }),
          },
        }),
      });
      toast.success(response.data.message);
      onSaved();
    } catch (err) {
      const message = apiErrorMessage(err);
      setError(message || t("admin.common.actionError"));
      setSaving(false);
    }
  };

  return (
    <Modal onClose={onClose} labelledBy={titleId}>
      <DialogHeading id={titleId} title={t("admin.userDetails.editProfileTitle")} icon={UserRoundPen} tone="success" />
      <form ref={formRef} noValidate onSubmit={handleSubmit} className={modalFormStyle}>
        <ModalBody className={`${DIALOG_BODY} space-y-4`}>
          <p className={DIALOG_TEXT}>{t("admin.userDetails.editProfileText", { name })}</p>
          {error && (
            <p role="alert" className="flex items-center gap-2 rounded-2xl border border-danger-100 bg-danger-50 px-3.5 py-2.5 text-sm text-danger-700">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {fields.map(({ field, label, icon, wide, required = false }) => {
              const setValue = (value: string) => setValues((current) => ({ ...current, [field]: value }));
              const id = `${fieldId}-${field}`;
              const error = errorFor(field);
              return (
                <div key={field} className={wide ? "sm:col-span-2" : undefined}>
                  <CardField id={id} label={label} icon={icon} required={required} error={error}>
                    {field === "city_id" ? (
                      <>
                        <CitySelect
                          {...cardFieldProps(id, { required, error })}
                          value={values.city_id}
                          onChange={setValue}
                          emptyLabel={t("cities.choose")}
                          onBlur={blur(field)}
                          className={cardInputClass({ error, icon: true, extra: "cursor-pointer appearance-none pr-10" })}
                        />
                        <ChevronDown
                          className="pointer-events-none absolute top-1/2 right-3.5 h-[18px] w-[18px] -translate-y-1/2 text-neutral-600"
                          aria-hidden="true"
                        />
                      </>
                    ) : (
                      <input
                        {...cardFieldProps(id, { required, error })}
                        type="text"
                        value={values[field]}
                        onChange={(e) => setValue(e.target.value)}
                        onBlur={blur(field)}
                        className={cardInputClass({ error, icon: true })}
                      />
                    )}
                  </CardField>
                </div>
              );
            })}
            {isBusiness && (
              <div className="sm:col-span-2">
                <p className={CARD_LABEL}>{t("location.title")}</p>
                <LocationPicker
                  value={location}
                  onChange={setLocation}
                  cityCenter={city ? { latitude: city.latitude, longitude: city.longitude } : null}
                />
              </div>
            )}
            {isBusiness && (
              <div className="space-y-5 sm:col-span-2">
                <WeeklyHoursEditor
                  label={t("admin.userDetails.openingHours")}
                  value={openingSchedule}
                  onChange={setOpeningSchedule}
                />
                {user.role === "STORE" && (
                  <WeeklyHoursEditor
                    label={t("admin.userDetails.pickupHours")}
                    value={pickupSchedule}
                    onChange={setPickupSchedule}
                  />
                )}
              </div>
            )}
            {user.role === "STORE" && (
              <fieldset className="space-y-2 rounded-2xl border border-[#EEEDEB] px-4 pt-2 pb-4 sm:col-span-2">
                <legend className="px-1 text-sm font-bold text-neutral-900">{t("orderSettings.title")}</legend>
                <Switch
                  showLabel
                  checked={deliveryEnabled}
                  onChange={setDeliveryEnabled}
                  label={t("orderSettings.delivery", { provider: DELIVERY_PROVIDER_NAME })}
                />
                <div>
                  <Switch
                    showLabel
                    checked={ordersPaused}
                    onChange={setOrdersPaused}
                    label={t("orderSettings.adminPaused")}
                    describedBy={wasPaused && ordersPaused ? `${fieldId}-pause-end` : undefined}
                  />
                  {wasPaused && ordersPaused && (
                    <p id={`${fieldId}-pause-end`} className="ml-[60px] text-[13px] text-neutral-600">
                      {formatPauseEnd(user.orders_paused_until ?? null, t)}
                    </p>
                  )}
                </div>
                <CardField id={`${fieldId}-preparation`} label={t("orderSettings.preparation")} icon={Timer}>
                  <select
                    id={`${fieldId}-preparation`}
                    value={preparationMinutes}
                    onChange={(e) => setPreparationMinutes(Number(e.target.value))}
                    className={cardInputClass({ icon: true, extra: "cursor-pointer appearance-none pr-10" })}
                  >
                    {PREPARATION_MINUTES.map((minutes) => (
                      <option key={minutes} value={minutes}>
                        {t("orderSettings.minutes", { count: minutes })}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute top-1/2 right-3.5 h-[18px] w-[18px] -translate-y-1/2 text-neutral-600"
                    aria-hidden="true"
                  />
                </CardField>
              </fieldset>
            )}
            {isBusiness && (
              <div className="sm:col-span-2">
                <CardField id={`${fieldId}-description`} label={t("admin.userDetails.description")}>
                  <textarea
                    id={`${fieldId}-description`}
                    value={values.description}
                    onChange={(e) => setValues((current) => ({ ...current, description: e.target.value }))}
                    rows={3}
                    className={cardInputClass({ extra: "h-auto resize-none py-3" })}
                  />
                </CardField>
              </div>
            )}
          </div>
          <RequiredHint />
        </ModalBody>

        <ModalFooter className={DIALOG_FOOTER}>
          <button type="button" onClick={onClose} className={DIALOG_CANCEL}>
            {t("admin.common.cancel")}
          </button>
          <button type="submit" disabled={saving} className={DIALOG_PRIMARY}>
            {t("admin.userDetails.saveProfile")}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

export default EditProfileModal;
