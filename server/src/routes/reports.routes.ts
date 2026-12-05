import express from "express";
import { downloadReport, getReportRequests, requestReport, retryReport } from "../controllers/reportRequests.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";

// Both roles; each report only covers the caller's own order items (see pickupOwnership), and each
// request is only its owner's.
const router = express.Router();
router.use(authenticate, authorize("STORE", "RESTAURANT"));
router.get("/requests", getReportRequests);
router.post("/requests", requestReport);
router.get("/requests/:id/download", downloadReport);
router.post("/requests/:id/retry", retryReport);

export default router;
