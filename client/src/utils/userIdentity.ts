import type { TFunction } from "i18next";
import type { User } from "../types/index.js";

// How the logged-in account is shown (the header's profile button and the sidebar's My profile row):
// the display name, the role line, the avatar image and the initials when there is none.
export function userIdentity(user: User | null | undefined, t: TFunction) {
  // A branch (a store of a company) shows its name and its chain instead of the role.
  const isBranch = user?.role === "STORE" && Boolean(user.company_name);
  const roleLabel = isBranch
    ? t("header.branchOf", { branch: user?.business_name ?? "", company: user?.company_name ?? "" })
    : user?.role === "ADMIN"
      ? t("auth.adminRole")
      : user?.role === "COMPANY"
        ? t("auth.companyRole")
        : user?.role === "STORE"
          ? t("auth.storeRole")
          : t("auth.restaurantRole");
  // A company headquarters login shows its company's logo, a branch without its own logo too.
  const avatarUrl =
    (user?.role === "COMPANY" ? user.company_logo_url : user?.logo_url || (isBranch ? user?.company_logo_url : null)) ?? null;
  // Accounts created by an admin have no name until the profile is filled in.
  const fullName = `${user?.first_name ?? ""} ${user?.last_name ?? ""}`.trim();
  const displayName = fullName || user?.business_name || user?.email || "";
  const initials = fullName
    ? `${user?.first_name?.[0] ?? ""}${user?.last_name?.[0] ?? ""}`
    : displayName.slice(0, 1).toUpperCase();
  return { roleLabel, avatarUrl, displayName, initials };
}
