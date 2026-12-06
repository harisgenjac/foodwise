import express from "express";
import { register, login, logout, me } from "../controllers/auth.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { rateLimiters } from "../middleware/rateLimit.middleware.js";
import { protectDemoEmailField, protectDemoToken } from "../middleware/demo.middleware.js";
import { checkResetToken, forgotPassword, resetPassword } from "../controllers/password.controller.js";

const router = express.Router();

router.post("/register", register);
router.post("/login", rateLimiters.demo.login, rateLimiters.login, login);
router.post("/logout", logout);
router.get("/me", authenticate, me);
// Without a session: the emailed one-time links (see password.controller.ts). In demo mode not for
// the seeded demo accounts (demo.middleware.ts).
router.post("/forgot-password", protectDemoEmailField, rateLimiters.forgotPassword, forgotPassword);
router.post("/reset-password/check", protectDemoToken, checkResetToken);
router.post("/reset-password", protectDemoToken, resetPassword);

export default router;
