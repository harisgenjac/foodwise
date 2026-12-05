import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import api, { apiErrorMessage } from "../../api/axios.js";
import { Switch } from "../businessProfile/ui.js";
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

  return (
    <div
      data-testid="hero-orders"
      className="flex w-full items-center justify-between gap-4 rounded-2xl bg-white px-4 py-3 text-neutral-900 shadow-[0_10px_24px_rgba(0,0,0,0.18)] sm:w-auto"
    >
      <div className="min-w-0">
        <p className="text-[15px] font-bold">{t("storeHome.hero.receiving")}</p>
        <p id={statusId} className={`text-sm font-semibold ${paused ? "text-warning-700" : "text-brand-800"}`}>
          {pause === null ? "…" : paused ? t("profile.orders.pausedChip", { until }) : t("profile.orders.active")}
        </p>
      </div>
      <Switch
        checked={pause !== null && !paused}
        disabled={pause === null || saving}
        onChange={(on) => (on ? save({ orders_paused: false, orders_paused_until: null }) : setAsking(true))}
        label={t("storeHome.hero.receiving")}
        describedBy={statusId}
        testId="hero-orders-switch"
      />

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
