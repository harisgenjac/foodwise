import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import api from "../api/axios.js";
import { formatKm } from "../components/dashboard/OfferCard.js";
import { formatNumber } from "../utils/numbers.js";
import type { Cart, CartLine } from "../types/index.js";

// What changed on a line since it went into the cart, from its flags (GET /cart): less is free than
// the cart's quantity, or the price is different from the one the restaurant saw.
const needsFix = (line: CartLine) =>
  !line.flags.unavailable && (line.flags.quantity_exceeds || line.flags.price_lowered || line.flags.price_raised);

// One state of a line; a line is fixed once per state, so a refused change is not sent again and again.
const stateKey = (line: CartLine) =>
  [line.product_id, line.quantity, line.available_quantity, line.discounted_price, line.unit_price_seen].join(":");

// The cart follows the store's changes on its own (docs/product.md): a line with less available is
// lowered to what is available, and a changed price is taken (PUT /cart/items/:id with accept_price),
// each with a short toast ("Mladi sir: količina smanjena na 2 kom, toliko je dostupno.", "Mladi sir:
// nova cijena 3,10 KM"). `fixing` is true while the changes are saved.
export function useCartAutoFix(cart: Cart | null, setCart: (cart: Cart) => void) {
  const { t, i18n } = useTranslation();
  const handled = useRef(new Set<string>());
  const [fixing, setFixing] = useState(false);

  useEffect(() => {
    if (!cart) return;
    const lines = cart.items.filter((line) => needsFix(line) && !handled.current.has(stateKey(line)));
    if (lines.length === 0) return;
    lines.forEach((line) => handled.current.add(stateKey(line)));
    let latest: Cart | null = null;
    setFixing(true);
    void (async () => {
      for (const line of lines) {
        const available = Number(line.available_quantity);
        const quantity = line.flags.quantity_exceeds ? available : Number(line.quantity);
        try {
          const response = await api.put(`/cart/items/${line.product_id}`, { quantity, accept_price: true });
          latest = response.data.cart;
          if (line.flags.quantity_exceeds) {
            toast(
              t("cart.quantityReduced", {
                name: line.name,
                amount: `${formatNumber(available, i18n.language, 3, 0)} ${line.unit}`,
              }),
            );
          }
          if (line.flags.price_lowered || line.flags.price_raised) {
            toast(t("cart.priceChanged", { name: line.name, price: formatKm(Number(line.discounted_price), i18n.language) }));
          }
        } catch (err) {
          // The line changed again meanwhile; the next GET /cart shows its new state.
          console.error("Error updating a changed cart line:", err);
        }
      }
      if (latest) setCart(latest);
      setFixing(false);
    })();
  }, [cart, setCart, t, i18n.language]);

  return fixing;
}
