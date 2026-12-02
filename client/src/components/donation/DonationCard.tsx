import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useDonationLabels } from "../../hooks/useDonationLabels.js";
import ProductImage from "../product/ProductImage.js";
import { formatKm } from "../dashboard/OfferCard.js";
import { DONATION_CARD } from "./donationStyles.js";
import {
  DONATION_STATUS_STYLES,
  DONATION_TYPE_STYLES,
  PORTION_UNIT,
  getDonationImage,
  shortTime,
} from "../../utils/donations.js";
import { daysFromToday, formatDisplayDate } from "../../utils/expiry.js";
import { formatDate } from "../../utils/admin.js";
import { formatNumber } from "../../utils/numbers.js";
import type { DonationOffer } from "../../types/index.js";

interface DonationCardProps {
  donation: DonationOffer;
  // The buttons at the bottom (the list's Uredi and delete); none in the form's preview.
  actions?: ReactNode;
  // The form's preview: a lower image and tighter spacing, no description.
  compact?: boolean;
}

const CHIP = "inline-flex items-center rounded-full px-2.5 text-xs font-bold";

// A donation on Doniraj hranu and in the form's preview: the image (own or the category's) with
// the type badge and the category, the name, the date and the status, the description, the details
// box, the serving and allergen chips and the actions. An expired donation's image is greyscale.
function DonationCard({ donation, actions, compact = false }: DonationCardProps) {
  const { t, i18n } = useTranslation();
  const labels = useDonationLabels();
  // The short unit, as the cart shows it ("kg", "kom"), and "porcija" for a portion.
  const unit = donation.unit === PORTION_UNIT ? labels.units[PORTION_UNIT] : donation.unit;
  const pickupFrom = shortTime(donation.pickup_from);
  const pickupUntil = shortTime(donation.pickup_until);
  const pickupWindow = pickupFrom || pickupUntil ? [pickupFrom, pickupUntil].filter(Boolean).join(" – ") : "—";
  const expiry = donation.expiry_date ? donation.expiry_date.slice(0, 10) : "";
  const days = expiry ? daysFromToday(expiry) : null;
  const expiryText =
    days === null
      ? "—"
      : days === 0
        ? t("donations.card.today")
        : days === 1
          ? t("donations.card.tomorrow")
          : formatDisplayDate(expiry);
  const quantity = Number(donation.quantity);
  const quantityText = quantity > 0 ? `${formatNumber(quantity, i18n.language, 2, 0)} ${unit}` : "—";
  const expired = donation.status === "Expired";
  // The form's preview has no price or unit until they are typed in.
  const donorPrice = Number(donation.donation_price ?? 0);
  const donorPriceText =
    donorPrice > 0 ? [formatKm(donorPrice, i18n.language), unit].filter(Boolean).join(" / ") : "—";
  const chipHeight = compact ? "h-6" : "h-[26px]";

  return (
    <article data-testid="donation-card" className={`flex flex-col overflow-hidden ${DONATION_CARD}`}>
      <div className={`relative overflow-hidden bg-neutral-100 ${compact ? "h-[130px]" : "h-[150px]"}`}>
        <ProductImage
          imageUrl={donation.image_url}
          fallbackSrc={getDonationImage(donation.category)}
          alt={donation.name}
          className={`h-full w-full object-cover ${expired ? "grayscale" : ""}`}
        />
        <span
          data-testid="donation-type-badge"
          className={`absolute top-3 left-3 flex h-[26px] items-center rounded-full px-2.5 text-xs font-extrabold ${DONATION_TYPE_STYLES[donation.donation_type]}`}
        >
          {labels.typeBadges[donation.donation_type]}
        </span>
        {donation.category && (
          <span className="absolute top-3 right-3 flex h-[26px] items-center rounded-full bg-white/90 px-2.5 text-xs font-bold text-neutral-700">
            {labels.categories[donation.category] || donation.category}
          </span>
        )}
      </div>

      <div className={`flex flex-1 flex-col ${compact ? "gap-2.5 px-4 pt-3.5 pb-4" : "gap-3 px-[18px] pt-4 pb-[18px]"}`}>
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <h2 className={`font-extrabold break-words text-neutral-900 ${compact ? "text-base" : "text-[17px]"}`}>
              {donation.name || t("donations.form.namePlaceholder")}
            </h2>
            {!compact && (
              <p className="text-xs text-neutral-500">
                {t("donations.card.published", { date: formatDate(donation.created_at) })}
              </p>
            )}
          </div>
          <span
            data-testid="donation-status"
            className={`${CHIP} ${chipHeight} shrink-0 ${DONATION_STATUS_STYLES[donation.status]}`}
          >
            {labels.statuses[donation.status]}
          </span>
        </div>

        {!compact && donation.description && (
          <p className="line-clamp-2 text-sm leading-[1.45] text-neutral-600">{donation.description}</p>
        )}

        <dl
          className={`grid grid-cols-[1fr_auto] bg-neutral-50 ${
            compact ? "gap-1.5 rounded-xl px-3 py-2.5 text-[13px]" : "gap-2 rounded-[14px] px-3.5 py-3 text-sm"
          }`}
        >
          <dt className="text-neutral-600">{t("donations.card.donorPays")}</dt>
          <dd className="font-extrabold">
            {donation.donation_type === "SPONSORED" ? (
              <span className="text-neutral-900">{donorPriceText}</span>
            ) : (
              <span className="text-brand-800">{t("donations.card.free")}</span>
            )}
          </dd>
          <dt className="text-neutral-600">{t("dashboard.quantity")}</dt>
          <dd className="font-bold text-neutral-900">{quantityText}</dd>
          <dt className="text-neutral-600">{t("donations.card.expiry")}</dt>
          <dd className="font-bold text-neutral-900">{expiryText}</dd>
          <dt className="text-neutral-600">{t("donations.card.pickup")}</dt>
          <dd className="font-bold text-neutral-900">{pickupWindow}</dd>
        </dl>

        {(donation.serving_temperature || donation.allergens.length > 0) && (
          <ul className="flex flex-wrap gap-1.5" aria-label={t("donations.card.mealDetails")}>
            {donation.serving_temperature && (
              <li className={`${CHIP} ${chipHeight} bg-accent-100 text-accent-700`}>
                {labels.temperatures[donation.serving_temperature]}
              </li>
            )}
            {donation.allergens.map((allergen) => (
              <li key={allergen} className={`${CHIP} ${chipHeight} bg-warning-100 text-warning-800`}>
                {labels.allergens[allergen] || allergen}
              </li>
            ))}
          </ul>
        )}

        {actions && <div className="mt-auto flex gap-2">{actions}</div>}
      </div>
    </article>
  );
}

export default DonationCard;
