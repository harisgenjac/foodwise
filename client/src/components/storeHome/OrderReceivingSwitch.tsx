import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import api, { apiErrorMessage } from "../../api/axios.js";
import PauseOrdersModal from "../profile/PauseOrdersModal.js";
import { formatPauseEnd, isPaused, pauseUntil, type PauseOption } from "../../utils/orderPause.js";
import type { StorePause } from "../../types/index.js";

// "Primam narudžbe" in the corner of the store home's hero: a busy shop pauses new orders in two
// taps. Switching it off asks how long (the dialog My profile uses) and saves at once; switching it
// on resumes at once. The state comes from GET /users/me and the answer of
// PATCH /users/me/order-settings.
function OrderReceivingSwitch() {
  const { t } = useTranslation();
  const statusId = useId();
  // null while loading.
  const [pause, setPause] = useState<StorePause | null>(null);
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get("/users/me")
      .then((response) => {
        const user = response.data.user;
        setPause({ orders_paused: user.orders_paused ?? false, orders_paused_until: user.orders_paused_until ?? null });
      })
      .catch((err) => console.error("Error fetching the order pause:", err));
  }, []);

  const save = async (next: StorePause) => {
    setSaving(true);
    try {
      const response = await api.patch("/users/me/order-settings", next);
      const settings = response.data.settings;
      setPause({ orders_paused: settings.orders_paused, orders_paused_until: settings.orders_paused_until ?? null });
      toast.success(response.data.message);
      setAsking(false);
    } catch (err) {
      toast.error(apiErrorMessage(err) || t("storeHome.hero.receivingError"));
    } finally {
      setSaving(false);
    }
  };

  const paused = isPaused(pause);
  const until = formatPauseEnd(pause?.orders_paused_until ?? null, t);

  const on = pause !== null && !paused;
  const toggle = () => (on ? setAsking(true) : save({ orders_paused: false, orders_paused_until: null }));

  return (
    <div
      data-testid="hero-orders"
      // On phones it fills its column of the hero's button row: "Narudžbe" on the left, the switch on
      // the right (the colours say whether orders come in).
      className={`inline-flex h-[50px] min-w-0 items-center justify-between gap-1.5 rounded-full border pr-1.5 pl-3.5 text-[15px] font-bold text-white transition-colors sm:justify-start sm:gap-3 sm:pr-2.5 sm:pl-5 sm:text-base ${
        on ? "border-[rgba(190,242,100,0.5)] bg-[rgba(190,242,100,0.14)]" : "border-[rgba(252,165,165,0.6)] bg-[rgba(252,165,165,0.14)]"
      }`}
    >
      <span aria-hidden="true" className="hidden sm:inline">
        {on || pause === null ? t("storeHome.hero.receiving") : t("storeHome.hero.paused")}
      </span>
      <span aria-hidden="true" className="truncate sm:hidden">
        {t("storeHome.hero.ordersShort")}
      </span>
      {/* How long the pause lasts, for screen readers (the pill only says it is paused). */}
      <span id={statusId} className="sr-only">
        {pause === null ? "" : paused ? t("profile.orders.pausedChip", { until }) : t("profile.orders.active")}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={t("storeHome.hero.receiving")}
        aria-describedby={statusId}
        disabled={pause === null || saving}
        data-testid="hero-orders-switch"
        onClick={toggle}
        className="inline-flex shrink-0 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span
          aria-hidden="true"
          className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${on ? "bg-lime" : "bg-white/[0.22]"}`}
        >
          <span
            className={`absolute h-5 w-5 rounded-full shadow transition-transform ${
              on ? "translate-x-6 bg-brand-900" : "translate-x-1 bg-white"
            }`}
          />
        </span>
      </button>

      {asking && (
        <PauseOrdersModal
          busy={saving}
          onConfirm={(option: PauseOption) => save({ orders_paused: true, orders_paused_until: pauseUntil(option) })}
          onClose={() => setAsking(false)}
        />
      )}
    </div>
  );
}

export default OrderReceivingSwitch;
