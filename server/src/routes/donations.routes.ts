import express from "express";
import {
  createDonation,
  deleteDonation,
  donateProduct,
  getDonationById,
  getMineDonations,
  returnDonationToProduct,
  updateDonation,
} from "../controllers/donations.controller.js";
import { uploadProductImage } from "../controllers/products.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { uploadProductImageFile } from "../middleware/upload.middleware.js";
import { rateLimiters } from "../middleware/rateLimit.middleware.js";

const router = express.Router();

router.post("/", authenticate, authorize("STORE", "RESTAURANT"), rateLimiters.demo.donations, createDonation);
// A donation image, uploaded before the form is saved (same files and rules as product images).
router.post("/images", authenticate, authorize("STORE", "RESTAURANT"), rateLimiters.upload, rateLimiters.demo.upload, uploadProductImageFile, uploadProductImage);
router.get("/mine", authenticate, authorize("STORE", "RESTAURANT"), getMineDonations);
router.post("/from-product/:productId", authenticate, authorize("STORE"), rateLimiters.demo.donations, donateProduct);
router.post("/:id/return-to-product", authenticate, authorize("STORE"), returnDonationToProduct);
router.get("/:id", authenticate, authorize("STORE", "RESTAURANT"), getDonationById);
router.put("/:id", authenticate, authorize("STORE", "RESTAURANT"), updateDonation);
router.delete("/:id", authenticate, authorize("STORE", "RESTAURANT"), deleteDonation);

export default router;
