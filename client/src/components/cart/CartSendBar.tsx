import { useTranslation } from "react-i18next";
import { Send } from "lucide-react";
import { formatKm } from "../dashboard/OfferCard.js";

interface CartSendBarProps {
  // "Preuzimanje · danas u 17:30", "Dostava · standardna, 30–40 min", …
  choice: string;
  total: number;
  saving: number;
  // Why the order cannot be sent yet (shown under the bar), or null.
  reason: string | null;
  sending: boolean;
  // Disabled without a shown reason (e.g. while a quote or a cart change is loading).
  waiting: boolean;
  onSend: () => void;
}

const REASON_ID = "cart-send-reason";

// The cart's send bar (design/cart/): a dark green bar that sticks to the bottom of the content
// (above the bottom navigation on phones) with the choice, the total with the saving in lime and
// "Pošalji narudžbu". It is the page's last element, so it never covers the last card or the
// footer. A disabled button names its reason under the bar (aria-describedby).
function CartSendBar({ choice, total, saving, reason, sending, waiting, onSend }: CartSendBarProps) {
  const { t, i18n } = useTranslation();
  const disabled = sending || waiting || reason !== null;
  return (
    <>
      <div
        data-testid="cart-send-bar"
        className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-[28px] bg-brand-900 py-3.5 pr-3.5 pl-5 text-white shadow-[0_12px_32px_rgba(5,46,22,0.3)] sm:rounded-full sm:pl-6 md:bottom-6"
      >
        <div className="min-w-0">
          <p data-testid="cart-send-choice" className="text-[13px] text-brand-200">
            {choice}
          </p>
          <p className="text-[22px] font-extrabold">
            <span data-testid="cart-send-total">{formatKm(total, i18n.language)}</span>
            {saving > 0 && (
              <span className="ml-1.5 text-[13px] font-semibold text-lime">
                {t("cart.bar.saving", { amount: formatKm(saving, i18n.language) })}
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onSend}
          disabled={disabled}
          aria-describedby={reason ? REASON_ID : undefined}
          className="flex h-[52px] flex-1 cursor-pointer items-center justify-center gap-2.5 rounded-full bg-lime px-[26px] text-base font-extrabold text-brand-900 hover:brightness-95 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-lime disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
        >
          <Send className="h-[18px] w-[18px]" aria-hidden="true" />
          {t("cart.bar.send")}
        </button>
      </div>
      {reason && (
        <p id={REASON_ID} data-testid="cart-send-reason" className="-mt-2 text-center text-[13px] font-semibold text-warning-800">
          {reason}
        </p>
      )}
    </>
  );
}

export default CartSendBar;
