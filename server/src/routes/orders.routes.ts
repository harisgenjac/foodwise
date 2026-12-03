import express from "express";
import {
  cancelFailedDeliveryRoute,
  cancelOrderRoute,
  completeOrderRoute,
  createOrder,
  decideOrderRoute,
  getMineOrders,
  getMineOrdersSummary,
  getOrder,
  getOrderPickupCounts,
  getOrderPickups,
  getPackingList,
  getStoreOrders,
  prepareOrderRoute,
  rateCourierRoute,
  reportProblemRoute,
  switchToPickupRoute,
  unprepareOrderRoute,
} from "../controllers/orders.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";

const router = express.Router();
router.post("/", authenticate, authorize("RESTAURANT"), createOrder);
router.get("/mine", authenticate, authorize("RESTAURANT"), getMineOrders);
router.get("/mine/summary", authenticate, authorize("RESTAURANT"), getMineOrdersSummary);
router.get("/store", authenticate, authorize("STORE"), getStoreOrders);
router.get("/pickups", authenticate, authorize("STORE"), getOrderPickups);
router.get("/packing", authenticate, authorize("STORE"), getPackingList);
router.get("/pickups/counts", authenticate, authorize("STORE"), getOrderPickupCounts);
// Actions are POST /orders/:id/<action>: an action with a body, not a field update.
router.post("/:id/decision", authenticate, authorize("STORE"), decideOrderRoute);
router.post("/:id/cancel", authenticate, authorize("RESTAURANT"), cancelOrderRoute);
router.post("/:id/complete", authenticate, authorize("STORE"), completeOrderRoute);
// Priprema: POST marks the order ready, DELETE moves it back to preparation.
router.post("/:id/prepared", authenticate, authorize("STORE"), prepareOrderRoute);
router.delete("/:id/prepared", authenticate, authorize("STORE"), unprepareOrderRoute);
router.post("/:id/switch-to-pickup", authenticate, authorize("RESTAURANT"), switchToPickupRoute);
router.post("/:id/cancel-failed-delivery", authenticate, authorize("RESTAURANT"), cancelFailedDeliveryRoute);
router.post("/:id/problems", authenticate, authorize("RESTAURANT"), reportProblemRoute);
router.post("/:id/courier-rating", authenticate, authorize("RESTAURANT"), rateCourierRoute);
router.get("/:id", authenticate, authorize("STORE", "RESTAURANT"), getOrder);

export default router;
