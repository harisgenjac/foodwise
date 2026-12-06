import express from "express";
import { getMyCompany, updateMyCompany, uploadCompanyLogo } from "../controllers/company.controller.js";
import {
  createCompanyBranch,
  deactivateCompanyBranch,
  getBranchDetails,
  getBranchProducts,
  getBranchOrders,
  getBranches,
  reactivateCompanyBranch,
  resendCompanyBranchInvitation,
  setCompanyBranchPassword,
  updateCompanyBranch,
} from "../controllers/companyBranches.controller.js";
import {
  approveBranchTopupRequest,
  createBranchRequest,
  getBranchCredits,
  getBranchTopupRequestCount,
  getBranchTopupRequests,
  getCompanyCreditRequests,
  getCompanyCredits,
  rejectBranchTopupRequest,
  setBranchAutoRenew,
  withdrawBranchRequest,
} from "../controllers/companyCredits.controller.js";
import { getCompanyDashboard } from "../controllers/companyDashboard.controller.js";
import { downloadReport, getReportRequests, requestReport, retryReport } from "../controllers/reportRequests.controller.js";
import { getPlans, getTopupPackages } from "../controllers/credits.controller.js";
import { uploadLogoFile } from "../middleware/upload.middleware.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { rateLimiters } from "../middleware/rateLimit.middleware.js";
import { noInvitationInDemo, protectDemoUserParam } from "../middleware/demo.middleware.js";

// The headquarters' own company. Every other store, restaurant and admin endpoint keeps
// rejecting the COMPANY role through its authorize list.
const router = express.Router();
router.use(authenticate, authorize("COMPANY"));

router.get("/dashboard", getCompanyDashboard);
router.get("/me", getMyCompany);
router.put("/me", updateMyCompany);
router.post("/me/logo", rateLimiters.upload, rateLimiters.demo.upload, uploadLogoFile, uploadCompanyLogo);
router.get("/branches", getBranches);
router.post("/branches", noInvitationInDemo, rateLimiters.demo.branches, createCompanyBranch);
router.get("/branches/:id", getBranchDetails);
router.put("/branches/:id", updateCompanyBranch);
router.get("/branches/:id/products", getBranchProducts);
router.get("/branches/:id/orders", getBranchOrders);
// Demo mode: a seeded branch keeps its login and access; a new branch gets a temporary password.
router.patch("/branches/:id/password", protectDemoUserParam("id"), rateLimiters.password, setCompanyBranchPassword);
router.post("/branches/:id/invitation", protectDemoUserParam("id"), resendCompanyBranchInvitation);
router.post("/branches/:id/deactivate", protectDemoUserParam("id"), deactivateCompanyBranch);
router.post("/branches/:id/reactivate", reactivateCompanyBranch);
router.get("/branches/:id/credits", getBranchCredits);
router.post("/branches/:id/credits/requests", rateLimiters.demo.creditRequests, createBranchRequest);
router.delete("/branches/:id/credits/requests/:requestId", withdrawBranchRequest);
router.patch("/branches/:id/credits/auto-renew", setBranchAutoRenew);
router.get("/credits", getCompanyCredits);
router.get("/credits/plans", getPlans);
router.get("/credits/topup-packages", getTopupPackages);
router.get("/credits/requests", getCompanyCreditRequests);
router.get("/credits/branch-requests", getBranchTopupRequests);
router.get("/credits/branch-requests/count", getBranchTopupRequestCount);
router.post("/credits/branch-requests/:id/approve", approveBranchTopupRequest);
router.post("/credits/branch-requests/:id/reject", rejectBranchTopupRequest);
router.get("/reports/requests", getReportRequests);
router.post("/reports/requests", rateLimiters.demo.reports, requestReport);
router.get("/reports/requests/:id/download", downloadReport);
router.post("/reports/requests/:id/retry", retryReport);

export default router;
