import type { Pool, PoolClient } from "pg";
import { enqueueNotificationEmails, insertedIds } from "../email/queue.js";
import { notBlocked } from "./visibility.js";

// The client translates notifications by `type`; `message` is the English fallback.
export type NotificationType =
  // Orders, linked by order_id: one notification per order event (docs/product.md).
  // To the store: a restaurant sent an order, or withdrew it.
  | "ORDER_CREATED"
  | "ORDER_CANCELLED"
  // To the restaurant: the store's decision, the pickup, a missed pickup (cancelled at midnight),
  // the 07:00 reminder.
  | "ORDER_ACCEPTED"
  | "ORDER_PARTIALLY_ACCEPTED"
  | "ORDER_REJECTED"
  // To both sides: the store did not answer in time (jobs/autoRejectOrders.ts).
  | "ORDER_AUTO_REJECTED"
  | "ORDER_COMPLETED"
  | "ORDER_PICKUP_MISSED"
  // To the store: the midnight job cancelled a missed pickup (jobs/cancelMissedPickups.ts), and
  // the restaurant gets ORDER_PICKUP_MISSED.
  | "ORDER_AUTO_CANCELLED_NOT_PICKED_UP"
  | "ORDER_PICKUP_TODAY"
  // To the restaurant: the expiry job cancelled some (ITEMS) or all of its Pending items, or
  // moderation removed some of them (all of them: ORDER_CANCELLED_BY_ADMIN).
  | "ORDER_ITEMS_EXPIRED"
  | "ORDER_EXPIRED"
  | "ORDER_ITEMS_REMOVED"
  // An admin's cancel (both sides, with the reason), a block or a removed product (the other side).
  | "ORDER_CANCELLED_BY_ADMIN"
  // To the restaurant when a branch is deactivated (by its headquarters or an admin).
  | "ORDER_CANCELLED_STORE_CLOSED"
  // To both sides of a delivery order: the delivery could not be created, or failed (or the
  // provider cancelled it) before the courier picked the goods up, and the restaurant then switches to
  // pickup or cancels.
  | "DELIVERY_FAILED"
  // To both sides: the courier picked the goods up but could not deliver them (the order stays
  // InDelivery until an admin cancels it), or delivered them (the order is Completed).
  | "DELIVERY_FAILED_AFTER_PICKUP"
  | "DELIVERY_DELIVERED"
  // To the store: after a failed delivery the restaurant picks the order up itself, or cancels it.
  | "ORDER_SWITCHED_TO_PICKUP"
  | "ORDER_CANCELLED_DELIVERY_FAILED"
  // Problem reports, linked by order_id (services/orderProblems.ts): to every admin when a
  // restaurant reports one (the report's text as details), and to the restaurant when an admin
  // replies or resolves it (the reply as details).
  | "ORDER_PROBLEM_REPORTED"
  | "ORDER_PROBLEM_REPLIED"
  | "ORDER_PROBLEM_RESOLVED"
  | "PRODUCT_EXPIRED"
  | "PRODUCT_SOLD_OUT"
  | "PRODUCT_EXPIRING_SOON"
  | "PRODUCT_REMOVED_BY_ADMIN"
  | "DONATION_REMOVED_BY_ADMIN"
  // To a company's headquarters when an admin acts on one of its branches, linked by branch_id.
  | "BRANCH_BLOCKED"
  | "BRANCH_UNBLOCKED"
  | "BRANCH_DEACTIVATED"
  | "BRANCH_REACTIVATED"
  // Inserted in bulk by createAnnouncement (admin.controller.ts), linked by announcement_id.
  | "PLATFORM_ANNOUNCEMENT"
  // Credits, linked by credit_request_id. CREATED goes to every admin (notifyAdminsOfCreditRequest).
  | "CREDIT_REQUEST_CREATED"
  | "CREDIT_REQUEST_APPROVED"
  | "CREDIT_REQUEST_REJECTED"
  // To the user, from the renewal job (jobs/creditRenewals.ts). SKIPPED has no request: none was
  // created because the plan is no longer offered.
  | "CREDIT_RENEWAL_CREATED"
  | "CREDIT_REQUEST_EXPIRED"
  | "CREDIT_RENEWAL_SKIPPED"
  // A branch's credits are managed by its headquarters (notifyCompanyHqOfCredit), linked by
  // credit_request_id and branch_id. To the headquarters: a branch asks for a top-up, an admin
  // decided or the month ended on one of its branches' requests.
  | "BRANCH_TOPUP_REQUESTED"
  | "BRANCH_CREDIT_REQUEST_APPROVED"
  | "BRANCH_CREDIT_REQUEST_REJECTED"
  | "BRANCH_CREDIT_REQUEST_EXPIRED"
  // To the branch: its headquarters forwarded its top-up request to the admin or rejected it
  // (with the headquarters' note as details).
  | "CREDIT_TOPUP_COMPANY_APPROVED"
  | "CREDIT_TOPUP_COMPANY_REJECTED"
  // To the user, when they reset their password with an emailed link. Its email is a system email
  // (sent even with email notifications off).
  | "PASSWORD_CHANGED"
  // To a store or restaurant when a report it requested is ready to download (services/reportRequests.ts).
  | "REPORT_READY";

interface NewNotification {
  userId: number;
  type: NotificationType;
  message: string;
  orderId?: number | null;
  productId?: number | null;
  donationId?: number | null;
  creditRequestId?: number | null;
  branchId?: number | null;
  // Free text the client shows next to the translated notification (an admin's reason).
  details?: string | null;
}

// Every function here that inserts notifications also queues their emails
// (enqueueNotificationEmails) with the same db, so inside a transaction both are stored or neither
// is; the queue worker sends them later, so a failing email service never breaks the action. A new
// place that inserts notifications must do the same.

// Accepts the pool or a transaction client, so the insert can join the caller's transaction.
export const createNotification = async (
  db: Pool | PoolClient,
  {
    userId,
    type,
    message,
    orderId = null,
    productId = null,
    donationId = null,
    creditRequestId = null,
    branchId = null,
    details = null,
  }: NewNotification,
) => {
  const inserted = await db.query<{ id: number }>(
    `INSERT INTO notifications
       (user_id, type, message, order_id, product_id, donation_id, credit_request_id, branch_id, details)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING notifications.id`,
    [userId, type, message, orderId, productId, donationId, creditRequestId, branchId, details],
  );
  await enqueueNotificationEmails(db, insertedIds(inserted));
};

// An admin acted on a branch: every headquarters login of its company is told (the only
// notifications a headquarters gets besides announcements). Nothing for a store without a company.
export const notifyCompanyHq = async (
  db: Pool | PoolClient,
  branch: { id: number; company_id: number | null; business_name: string | null },
  type: "BRANCH_BLOCKED" | "BRANCH_UNBLOCKED" | "BRANCH_DEACTIVATED" | "BRANCH_REACTIVATED",
  details: string | null = null,
) => {
  if (branch.company_id === null) return;
  const verbs = {
    BRANCH_BLOCKED: "blocked",
    BRANCH_UNBLOCKED: "unblocked",
    BRANCH_DEACTIVATED: "deactivated",
    BRANCH_REACTIVATED: "reactivated",
  };
  const inserted = await db.query<{ id: number }>(
    `INSERT INTO notifications (user_id, type, message, branch_id, details)
     SELECT users.id, $1, $2, $3, $4
     FROM users
     WHERE users.role = 'COMPANY' AND users.company_id = $5 AND users.is_blocked = false
     RETURNING notifications.id`,
    [
      type,
      `Branch ${verbs[type]} by the platform administrator: ${branch.business_name ?? ""}`,
      branch.id,
      details,
      branch.company_id,
    ],
  );
  await enqueueNotificationEmails(db, insertedIds(inserted));
};

// A credit request of a branch concerns its headquarters, which asks and pays for the branch's
// credits: every unblocked headquarters login of the company is told. Nothing for a user without a
// company. The admin's note never goes into these notifications.
export const notifyCompanyHqOfCredit = async (
  db: Pool | PoolClient,
  requestId: number,
  type:
    | "BRANCH_TOPUP_REQUESTED"
    | "BRANCH_CREDIT_REQUEST_APPROVED"
    | "BRANCH_CREDIT_REQUEST_REJECTED"
    | "BRANCH_CREDIT_REQUEST_EXPIRED",
  message: string,
) => {
  const inserted = await db.query<{ id: number }>(
    `INSERT INTO notifications (user_id, type, message, credit_request_id, branch_id)
     SELECT headquarters.id, $2, $3, credit_requests.id, branches.id
     FROM credit_requests
     JOIN users AS branches ON branches.id = credit_requests.user_id
     JOIN users AS headquarters ON headquarters.company_id = branches.company_id
     WHERE credit_requests.id = $1 AND branches.role = 'STORE'
       AND headquarters.role = 'COMPANY' AND headquarters.is_blocked = false
     RETURNING notifications.id`,
    [requestId, type, message],
  );
  await enqueueNotificationEmails(db, insertedIds(inserted));
};

// A new pending credit request needs an admin's decision, so every active admin is told.
export const notifyAdminsOfCreditRequest = async (db: Pool | PoolClient, requestId: number, message: string) => {
  const inserted = await db.query<{ id: number }>(
    `INSERT INTO notifications (user_id, type, message, credit_request_id)
     SELECT users.id, 'CREDIT_REQUEST_CREATED', $2, $1
     FROM users
     WHERE users.role = 'ADMIN' AND users.is_blocked = false
     RETURNING notifications.id`,
    [requestId, message],
  );
  await enqueueNotificationEmails(db, insertedIds(inserted));
};

// A restaurant reported a problem with an order: every active admin is told.
export const notifyAdminsOfOrderProblem = async (
  db: Pool | PoolClient,
  orderId: number,
  message: string,
  details: string | null,
) => {
  const inserted = await db.query<{ id: number }>(
    `INSERT INTO notifications (user_id, type, message, order_id, details)
     SELECT users.id, 'ORDER_PROBLEM_REPORTED', $2, $1, $3
     FROM users
     WHERE users.role = 'ADMIN' AND users.is_blocked = false
     RETURNING notifications.id`,
    [orderId, message, details],
  );
  await enqueueNotificationEmails(db, insertedIds(inserted));
};

// A platform announcement: one notification for every unblocked user of the given roles (stores,
// restaurants, headquarters). Returns how many were sent.
export const notifyAnnouncement = async (
  db: Pool | PoolClient,
  announcementId: number,
  message: string,
  roles: string[],
) => {
  const inserted = await db.query<{ id: number }>(
    `INSERT INTO notifications (user_id, type, message, announcement_id)
     SELECT users.id, 'PLATFORM_ANNOUNCEMENT', $1, $2
     FROM users
     WHERE ${notBlocked("users")} AND users.role::text = ANY($3)
     RETURNING notifications.id`,
    [message, announcementId, roles],
  );
  await enqueueNotificationEmails(db, insertedIds(inserted));
  return inserted.rowCount ?? 0;
};
