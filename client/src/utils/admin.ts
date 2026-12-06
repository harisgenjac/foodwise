import type { LucideIcon } from "lucide-react";
import { Building2, ShieldCheck, Store, UtensilsCrossed } from "lucide-react";
import type { Role, User } from "../types/index.js";

// Rows per page on the admin lists (the server allows up to 100).
export const ADMIN_PAGE_SIZE = 20;

// Every role (the users list filter). Company headquarters accounts are created with their
// company on the Companies page, so the new-user form offers only CREATABLE_ROLES.
export const ROLES: Role[] = ["STORE", "RESTAURANT", "COMPANY", "ADMIN"];
export const CREATABLE_ROLES: Role[] = ["STORE", "RESTAURANT", "ADMIN"];

// Each role's icon, in the soft green 40 px tile (the new-user form, the login page's demo card).
export const ROLE_ICONS: Record<Role, LucideIcon> = {
  STORE: Store,
  RESTAURANT: UtensilsCrossed,
  ADMIN: ShieldCheck,
  COMPANY: Building2,
};

export const ROLE_STYLES: Record<Role, string> = {
  STORE: "bg-brand-50 text-brand-800",
  RESTAURANT: "bg-info-50 text-info-700",
  ADMIN: "bg-neutral-800 text-white",
  COMPANY: "bg-neutral-100 text-neutral-700",
};

// Blocked on its own or through its company (the admin endpoints send both flags).
export const isEffectivelyBlocked = (user: Pick<User, "is_blocked" | "company_is_blocked">) =>
  Boolean(user.is_blocked || user.company_is_blocked);

// Business name, else full name, else email: accounts created by an admin have only an email.
export const accountName = (user: Pick<User, "email" | "first_name" | "last_name" | "business_name">) =>
  user.business_name || `${user.first_name ?? ""} ${user.last_name ?? ""}`.trim() || user.email;

// "04.12.2026." and "04.12.2026. 14:30" in local time: the shared formatters (utils/format).
export { formatDate, formatDateTime } from "./format.js";
