import express from "express";
import { getConfig } from "../controllers/config.controller.js";

const router = express.Router();

// Public: the login page reads it before anyone logs in.
router.get("/", getConfig);

export default router;
