import express from "express";
import rateLimit from "express-rate-limit";
import { trackVisit } from "../controllers/analytics.controller.js";

const router = express.Router();

const trackingLimiter = rateLimit({
    max: 120,
    windowMs: 15 * 60 * 1000, // 15 minutes
    message: "Too many tracking requests, please try again later.",
    standardHeaders: true,
    legacyHeaders: false,
});

router.post("/track", trackingLimiter, trackVisit);

export default router;
