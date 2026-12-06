import express from "express";
import {
  blockUser,
  resendInvitation,
  sendResetLink,
  createUser,
  getAdminActions,
  getAdminDonations,
  getAdminProducts,
  getStats,
  getUserDetails,
  getUsers,
  removeDonation,
  removeProduct,
  resetPassword,
  unblockUser,
  updateUserProfile,
} from "../controllers/admin.controller.js";
import { createAnnouncement, endAnnouncement, getAnnouncements } from "../controllers/adminAnnouncements.controller.js";
import {
  adjustUserCredits,
  approveCreditRequest,
  getCreditOverview,
  getCreditRequests,
  getPendingRequestCount,
  getUserLedger,
  rejectCreditRequest,
} from "../controllers/adminCredits.controller.js";
import {
  blockCompany,
  createCompany,
  getCompanies,
  getCompanyDetails,
  unblockCompany,
  updateCompany,
  attachBranch,
  deactivateBranchByAdmin,
  reactivateBranchByAdmin,
} from "../controllers/adminCompanies.controller.js";
import {
  cancelAdminOrder,
  getAdminOrder,
  getAdminOrders,
  getAdminProblems,
  updateAdminProblem,
} from "../controllers/adminOrders.controller.js";
import { getPlans } from "../controllers/credits.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { rateLimiters } from "../middleware/rateLimit.middleware.js";
import {
  noInvitationInDemo,
  protectDemoCompanyParam,
  protectDemoUserField,
  protectDemoUserParam,
} from "../middleware/demo.middleware.js";

const router = express.Router();
router.use(authenticate, authorize("ADMIN"));

// Demo mode: the protect* guards keep the seeded demo accounts' logins and access as they are, and
// new accounts get a temporary password (no email leaves the demo site). See demo.middleware.ts.

router.get("/stats", getStats);
router.get("/users", getUsers);
router.post("/users", noInvitationInDemo, rateLimiters.demo.adminCreate, createUser);
router.get("/users/:id", getUserDetails);
router.patch("/users/:id/password", protectDemoUserParam("id"), rateLimiters.password, resetPassword);
// Emailed links (see password.controller.ts): a new invitation while the user never logged in,
// or a password reset link.
router.post("/users/:id/invitation", protectDemoUserParam("id"), resendInvitation);
router.post("/users/:id/password-reset-link", protectDemoUserParam("id"), sendResetLink);
router.put("/users/:id/profile", updateUserProfile);
router.post("/users/:id/block", protectDemoUserParam("id"), blockUser);
router.post("/users/:id/unblock", unblockUser);
router.get("/products", getAdminProducts);
router.delete("/products/:id", removeProduct);
router.get("/donations", getAdminDonations);
router.delete("/donations/:id", removeDonation);
router.get("/orders", getAdminOrders);
router.get("/orders/:id", getAdminOrder);
router.post("/orders/:id/cancel", cancelAdminOrder);
router.get("/problems", getAdminProblems);
router.patch("/problems/:id", updateAdminProblem);
router.get("/announcements", getAnnouncements);
router.post("/announcements", rateLimiters.demo.adminCreate, createAnnouncement);
router.post("/announcements/:id/end", endAnnouncement);
router.get("/actions", getAdminActions);
router.get("/companies", getCompanies);
router.post("/companies", noInvitationInDemo, rateLimiters.demo.adminCreate, createCompany);
router.get("/companies/:id", getCompanyDetails);
router.put("/companies/:id", updateCompany);
router.post("/companies/:id/block", protectDemoCompanyParam("id"), blockCompany);
router.post("/companies/:id/unblock", unblockCompany);
router.post("/companies/:id/branches/attach", protectDemoUserField("user_id"), attachBranch);
router.post("/companies/:id/branches/:branchId/deactivate", protectDemoUserParam("branchId"), deactivateBranchByAdmin);
router.post("/companies/:id/branches/:branchId/reactivate", reactivateBranchByAdmin);
// The active plans (the same list stores and restaurants see), for the overview's plan filter.
router.get("/credits/plans", getPlans);
router.get("/credits/overview", getCreditOverview);
router.get("/credits/requests", getCreditRequests);
router.get("/credits/requests/pending-count", getPendingRequestCount);
router.post("/credits/requests/:id/approve", approveCreditRequest);
router.post("/credits/requests/:id/reject", rejectCreditRequest);
router.get("/credits/users/:id/ledger", getUserLedger);
router.post("/credits/users/:id/adjust", adjustUserCredits);

export default router;
