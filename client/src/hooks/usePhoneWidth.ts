import { useEffect, useState } from "react";

// Tailwind's sm breakpoint: a phone is narrower.
export const PHONE_QUERY = "(max-width: 639.98px)";

// True below Tailwind's sm breakpoint, updated when the width crosses it. For what CSS cannot switch
// (a horizontal row is a focusable, named region only on a phone).
export function usePhoneWidth() {
  const [phone, setPhone] = useState(() => window.matchMedia?.(PHONE_QUERY).matches === true);
  useEffect(() => {
    const query = window.matchMedia?.(PHONE_QUERY);
    if (!query) return;
    const update = () => setPhone(query.matches === true);
    update();
    // Safari before 14 has only addListener; without either the first answer stays.
    if (typeof query.addEventListener !== "function") return;
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return phone;
}

// The user asked for less motion: scrolling jumps instead of gliding.
export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
