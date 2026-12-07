import { Bell, ShoppingBag } from "lucide-react";
import {
  NOTIFICATION_META,
  formatRelativeTime,
  getNotificationGroup,
  getNotificationLink,
  getNotificationMeta,
  getNotificationText,
} from "./notifications.js";
import i18n from "../i18n/config.js";
import { makeNotification, makeOrderNotification, t } from "../test/utils.js";
import type { Notification } from "../context/NotificationsContext.js";

describe("getNotificationMeta", () => {
  it("returns the icon for the notification type", () => {
    expect(getNotificationMeta(makeOrderNotification()).icon).toBe(ShoppingBag);
  });

  it("falls back to the bell for untyped notifications", () => {
    expect(getNotificationMeta(makeNotification({ type: null })).icon).toBe(Bell);
  });

  it("has a translation for every notification type in both languages", () => {
    for (const type of Object.keys(NOTIFICATION_META)) {
      for (const lng of ["bs", "en"]) {
        expect(i18n.exists(`notifications.types.${type}`, { lng }), `${lng}: ${type}`).toBe(true);
      }
    }
  });
});

describe("getNotificationLink", () => {
  it("links to the order first, then the product", () => {
    expect(getNotificationLink(makeOrderNotification({ product_id: 9 }), "STORE")).toBe("/orders/20");
    expect(getNotificationLink(makeNotification({ product_id: 9 }), "STORE")).toBe("/products/9");
  });

  it("falls back to the role's order list", () => {
    const bare = makeNotification({ product_id: null });
    expect(getNotificationLink(bare, "STORE")).toBe("/orders");
    expect(getNotificationLink(bare, "RESTAURANT")).toBe("/my-orders");
    expect(getNotificationLink(bare, undefined)).toBe("/my-orders");
  });

  it("sends a donation notification to the donations page", () => {
    const removed = makeNotification({ type: "DONATION_REMOVED_BY_ADMIN", product_id: null, donation_id: 7 });
    expect(getNotificationLink(removed, "RESTAURANT")).toBe("/donate-food");
  });

  it("sends credit request notifications to the admin requests page or the Credits page", () => {
    const base = { product_id: null, credit_request_id: 4 };
    expect(getNotificationLink(makeNotification({ ...base, type: "CREDIT_REQUEST_CREATED" }), "ADMIN")).toBe(
      "/admin/credit-requests",
    );
    expect(getNotificationLink(makeNotification({ ...base, type: "CREDIT_REQUEST_APPROVED" }), "STORE")).toBe("/credits");
    expect(getNotificationLink(makeNotification({ ...base, type: "CREDIT_REQUEST_REJECTED" }), "STORE")).toBe("/credits");
  });

  it("sends renewal and expiry notices to the matching My profile section", () => {
    const base = { product_id: null, credit_request_id: 4 };
    const link = (overrides: Partial<Notification>) => getNotificationLink(makeNotification({ ...base, ...overrides }), "STORE");
    expect(link({ type: "CREDIT_RENEWAL_CREATED", credit_request_type: "SUBSCRIPTION" })).toBe("/my-profile#subscription");
    expect(link({ type: "CREDIT_REQUEST_EXPIRED", credit_request_type: "SUBSCRIPTION" })).toBe("/my-profile#subscription");
    expect(link({ type: "CREDIT_REQUEST_EXPIRED", credit_request_type: "TOPUP" })).toBe("/my-profile#topup");
    expect(link({ type: "CREDIT_RENEWAL_SKIPPED", credit_request_id: null })).toBe("/my-profile#subscription");
  });

  it("sends a ready report to the Reports page with its own text", () => {
    const notification = makeNotification({ type: "REPORT_READY", product_id: null, message: "Your report is ready." });
    expect(getNotificationLink(notification, "RESTAURANT")).toBe("/reports");
    expect(getNotificationLink(notification, "COMPANY")).toBe("/company/reports");
    expect(getNotificationText(notification, t)).toBe(t("notifications.types.REPORT_READY"));
  });
});

describe("getNotificationText", () => {
  it("translates by type with the product", async () => {
    await i18n.changeLanguage("en");
    expect(getNotificationText(makeNotification(), t)).toBe(t("notifications.types.PRODUCT_SOLD_OUT", { product: "Piletina" }));
  });

  it("names an order by its code and the other party, with an admin's reason", () => {
    expect(getNotificationText(makeOrderNotification(), t)).toBe(
      t("notifications.types.ORDER_CREATED", { code: "#K7PM", restaurant: "Restoran Ukus" }),
    );
    const cancelled = makeOrderNotification({ type: "ORDER_CANCELLED_BY_ADMIN", details: "Spor" });
    expect(getNotificationText(cancelled, t)).toBe(
      `${t("notifications.types.ORDER_CANCELLED_BY_ADMIN", { code: "#K7PM" })} ${t("notifications.reason", { reason: "Spor" })}`,
    );
    // The order is gone: the English message.
    expect(getNotificationText(makeOrderNotification({ order_code: null }), t)).toBe("New order #K7PM: 1 item.");
  });

  it("names a delivery's order by its code, without the provider's code as a reason", () => {
    const failed = makeOrderNotification({ type: "DELIVERY_FAILED", details: "OUT_OF_ZONE" });
    expect(getNotificationText(failed, t)).toBe(t("notifications.types.DELIVERY_FAILED", { code: "#K7PM" }));
    const switched = makeOrderNotification({ type: "ORDER_SWITCHED_TO_PICKUP" });
    expect(getNotificationText(switched, t)).toBe(
      t("notifications.types.ORDER_SWITCHED_TO_PICKUP", { code: "#K7PM", restaurant: "Restoran Ukus" }),
    );
  });

  it("adds the admin's reason after the translated text", () => {
    const removed = makeNotification({ type: "PRODUCT_REMOVED_BY_ADMIN", details: "Neispravan opis" });
    expect(getNotificationText(removed, t)).toBe(
      `${t("notifications.types.PRODUCT_REMOVED_BY_ADMIN", { product: "Piletina" })} ${t("notifications.reason", { reason: "Neispravan opis" })}`,
    );
  });

  it("describes credit requests by request type, credits and requester", () => {
    const created = makeNotification({
      type: "CREDIT_REQUEST_CREATED",
      product_name: null,
      credit_request_type: "TOPUP",
      credit_amount: 20,
      credit_requester: "Market Centar",
    });
    expect(getNotificationText(created, t)).toBe(
      t("notifications.credits.topupCreated", { credits: 20, requester: "Market Centar" }),
    );
    const approved = makeNotification({
      type: "CREDIT_REQUEST_APPROVED",
      product_name: null,
      credit_request_type: "SUBSCRIPTION",
      credit_amount: 50,
    });
    expect(getNotificationText(approved, t)).toBe(t("notifications.credits.subscriptionApproved", { credits: 50 }));
    // The request is gone: the type's generic text.
    const orphan = makeNotification({ type: "CREDIT_REQUEST_REJECTED", product_name: null, credit_request_type: null });
    expect(getNotificationText(orphan, t)).toBe(t("notifications.types.CREDIT_REQUEST_REJECTED"));
  });

  it("describes renewals, expired requests and a renewal that could not be created", () => {
    const credit = { product_name: null, product_id: null };
    const renewal = makeNotification({ ...credit, type: "CREDIT_RENEWAL_CREATED", credit_request_type: "SUBSCRIPTION", credit_amount: 50 });
    expect(getNotificationText(renewal, t)).toBe(t("notifications.credits.renewalCreated", { credits: 50 }));
    const expired = makeNotification({ ...credit, type: "CREDIT_REQUEST_EXPIRED", credit_request_type: "TOPUP", credit_amount: 20 });
    expect(getNotificationText(expired, t)).toBe(t("notifications.credits.topupExpired"));
    const skipped = makeNotification({ ...credit, type: "CREDIT_RENEWAL_SKIPPED", message: "English fallback" });
    expect(getNotificationText(skipped, t)).toBe(t("notifications.types.CREDIT_RENEWAL_SKIPPED"));
  });

  it("returns the stored message for untyped notifications or without a product", () => {
    expect(getNotificationText(makeNotification({ type: null, message: "Stara poruka" }), t)).toBe("Stara poruka");
    expect(getNotificationText(makeNotification({ product_name: null, message: "Bez proizvoda" }), t)).toBe(
      "Bez proizvoda",
    );
  });
});

describe("formatRelativeTime", () => {
  const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
  const MINUTE = 60_000;

  it.each([
    [10_000, "notifications.time.justNow", undefined],
    [5 * MINUTE, "notifications.time.minutesAgo", 5],
    [3 * 60 * MINUTE, "notifications.time.hoursAgo", 3],
    [2 * 24 * 60 * MINUTE, "notifications.time.daysAgo", 2],
  ])("formats %i ms ago", (ms, key, count) => {
    expect(formatRelativeTime(ago(ms), t, "bs")).toBe(t(key, { count }));
  });

  it("shows the date for anything older than a week", () => {
    const date = ago(10 * 24 * 60 * MINUTE);
    expect(formatRelativeTime(date, t, "en")).toBe(
      new Date(date).toLocaleDateString("en", { day: "numeric", month: "numeric", year: "numeric" }),
    );
  });

  it("treats future timestamps (clock skew) as just now", () => {
    expect(formatRelativeTime(new Date(Date.now() + MINUTE).toISOString(), t, "bs")).toBe(
      t("notifications.time.justNow"),
    );
  });
});

describe("getNotificationGroup", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 20, 9, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("groups by today, yesterday and earlier using local midnight", () => {
    expect(getNotificationGroup(new Date(2026, 9, 20, 0, 1).toISOString())).toBe("today");
    expect(getNotificationGroup(new Date(2026, 9, 19, 23, 59).toISOString())).toBe("yesterday");
    expect(getNotificationGroup(new Date(2026, 9, 19, 0, 0).toISOString())).toBe("yesterday");
    expect(getNotificationGroup(new Date(2026, 9, 18, 23, 59).toISOString())).toBe("earlier");
  });

  // Yesterday is the previous calendar day, not 24 hours back: those miss on the DST days.
  it("takes yesterday as the whole previous day after the spring DST change (a 23-hour day)", () => {
    // Monday 29 March 2027; Sunday the 28th had only 23 hours.
    vi.setSystemTime(new Date(2027, 2, 29, 9, 0));
    expect(getNotificationGroup(new Date(2027, 2, 28, 0, 0).toISOString())).toBe("yesterday");
    expect(getNotificationGroup(new Date(2027, 2, 27, 23, 30).toISOString())).toBe("earlier");
  });

  it("takes yesterday as the whole previous day after the autumn DST change (a 25-hour day)", () => {
    // Monday 26 October 2026; Sunday the 25th had 25 hours.
    vi.setSystemTime(new Date(2026, 9, 26, 9, 0));
    expect(getNotificationGroup(new Date(2026, 9, 25, 0, 0).toISOString())).toBe("yesterday");
    expect(getNotificationGroup(new Date(2026, 9, 24, 23, 59).toISOString())).toBe("earlier");
  });
});

describe("branch notifications", () => {
  const branchNotification = (overrides: Partial<Notification> = {}) =>
    makeNotification({
      type: "BRANCH_BLOCKED",
      product_id: null,
      product_name: null,
      branch_id: 21,
      branch_name: "Zornik Visoko",
      details: "Kršenje pravila",
      ...overrides,
    });

  it("opens the branch page for its headquarters", () => {
    expect(getNotificationLink(branchNotification(), "COMPANY")).toBe("/company/branches/21");
  });

  it("names the branch and adds the reason", () => {
    const blocked = t("notifications.types.BRANCH_BLOCKED", { branch: "Zornik Visoko" });
    const reason = t("notifications.reason", { reason: "Kršenje pravila" });
    expect(getNotificationText(branchNotification(), t)).toBe(blocked + " " + reason);
    expect(getNotificationText(branchNotification({ type: "BRANCH_REACTIVATED", details: null }), t)).toBe(
      t("notifications.types.BRANCH_REACTIVATED", { branch: "Zornik Visoko" }),
    );
  });
});

describe("branch credit notifications", () => {
  const credit = (overrides: Partial<Notification>) =>
    makeNotification({
      product_id: null,
      product_name: null,
      credit_request_id: 31,
      credit_request_type: "TOPUP",
      credit_amount: 20,
      ...overrides,
    });

  it("names the company and the branch in the admin's new request", () => {
    const created = credit({ type: "CREDIT_REQUEST_CREATED", credit_requester: "Zornik Tuzla", credit_company: "Zornik d.o.o." });
    expect(getNotificationText(created, t)).toBe(
      t("notifications.credits.topupCreated", { credits: 20, requester: "Zornik d.o.o. → Zornik Tuzla" }),
    );
  });

  it("tells the headquarters about a branch's request and opens its credits page", () => {
    const asked = credit({ type: "BRANCH_TOPUP_REQUESTED", branch_id: 22, branch_name: "Zornik Tuzla" });
    expect(getNotificationText(asked, t)).toBe(
      t("notifications.credits.branchTopupRequested", { credits: 20, branch: "Zornik Tuzla" }),
    );
    expect(getNotificationLink(asked, "COMPANY")).toBe("/company/credits");
    const approved = credit({ type: "BRANCH_CREDIT_REQUEST_APPROVED", branch_id: 22, branch_name: "Zornik Tuzla" });
    expect(getNotificationText(approved, t)).toBe(
      t("notifications.credits.branchTopupApproved", { credits: 20, branch: "Zornik Tuzla" }),
    );
    expect(getNotificationLink(approved, "COMPANY")).toBe("/company/branches/22");
  });

  it("tells the branch its headquarters' answer, with the note, linking to the top-up section", () => {
    const rejected = credit({ type: "CREDIT_TOPUP_COMPANY_REJECTED", details: "Ne sada." });
    expect(getNotificationText(rejected, t)).toBe(
      `${t("notifications.credits.companyTopupRejected", { credits: 20 })} ${t("notifications.reason", { reason: "Ne sada." })}`,
    );
    expect(getNotificationLink(rejected, "STORE")).toBe("/my-profile#topup");
    expect(getNotificationLink(credit({ type: "CREDIT_TOPUP_COMPANY_APPROVED" }), "STORE")).toBe("/my-profile#topup");
  });
});

describe("branch credit notifications", () => {
  const credit = (overrides: Partial<Notification>) =>
    makeNotification({
      product_id: null,
      product_name: null,
      credit_request_id: 31,
      credit_request_type: "TOPUP",
      credit_amount: 20,
      ...overrides,
    });

  it("names the company and the branch in the admin's new request", () => {
    const created = credit({ type: "CREDIT_REQUEST_CREATED", credit_requester: "Zornik Tuzla", credit_company: "Zornik d.o.o." });
    expect(getNotificationText(created, t)).toBe(
      t("notifications.credits.topupCreated", { credits: 20, requester: "Zornik d.o.o. → Zornik Tuzla" }),
    );
  });

  it("tells the headquarters about a branch's request and opens its credits page", () => {
    const asked = credit({ type: "BRANCH_TOPUP_REQUESTED", branch_id: 22, branch_name: "Zornik Tuzla" });
    expect(getNotificationText(asked, t)).toBe(
      t("notifications.credits.branchTopupRequested", { credits: 20, branch: "Zornik Tuzla" }),
    );
    expect(getNotificationLink(asked, "COMPANY")).toBe("/company/credits");
    const approved = credit({ type: "BRANCH_CREDIT_REQUEST_APPROVED", branch_id: 22, branch_name: "Zornik Tuzla" });
    expect(getNotificationText(approved, t)).toBe(
      t("notifications.credits.branchTopupApproved", { credits: 20, branch: "Zornik Tuzla" }),
    );
    expect(getNotificationLink(approved, "COMPANY")).toBe("/company/branches/22");
  });

  it("tells the branch its headquarters' answer, with the note, linking to the top-up section", () => {
    const rejected = credit({ type: "CREDIT_TOPUP_COMPANY_REJECTED", details: "Ne sada." });
    expect(getNotificationText(rejected, t)).toBe(
      `${t("notifications.credits.companyTopupRejected", { credits: 20 })} ${t("notifications.reason", { reason: "Ne sada." })}`,
    );
    expect(getNotificationLink(rejected, "STORE")).toBe("/my-profile#topup");
    expect(getNotificationLink(credit({ type: "CREDIT_TOPUP_COMPANY_APPROVED" }), "STORE")).toBe("/my-profile#topup");
  });
});
