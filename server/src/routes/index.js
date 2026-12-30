import express from "express";
const router = express.Router();
import { verifyJWT } from "../middlewares/token.middleware.js"

import textTemplateRoutes from "./textTemplate.routes.js";
import authRoutes from "./auth.routes.js";
import noteRoutes from "./note.routes.js"
import bookmarkRoutes from "./bookmark.routes.js"
import tagRoutes from "./tag.routes.js"
import jobApplicationRoutes from "./jobApplication.routes.js"
import adminRoutes from "./admin.routes.js"
import feedbackRoutes from "./feedback.routes.js"
import diaryRoutes from "./diary.routes.js"
import analyticsRoutes from "./analytics.routes.js"

router.use("/auth", authRoutes);
router.use("/analytics", analyticsRoutes);
router.use("/text-templates", verifyJWT, textTemplateRoutes);
router.use("/notes", verifyJWT, noteRoutes);
router.use("/bookmarks", verifyJWT, bookmarkRoutes);
router.use("/tags", verifyJWT, tagRoutes);
router.use("/job-applications", verifyJWT, jobApplicationRoutes);
router.use("/admin", adminRoutes);
router.use("/feedbacks", verifyJWT, feedbackRoutes);
router.use("/diary", verifyJWT, diaryRoutes);

export default router;