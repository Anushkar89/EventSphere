import { Router } from "express";
import adminRoutes from "./adminRoutes.js";
import attendanceRoutes from "./attendanceRoutes.js";
import authRoutes from "./authRoutes.js";
import eventRoutes from "./eventRoutes.js";
import healthRoutes from "./healthRoutes.js";
import notificationRoutes from "./notificationRoutes.js";
import passRoutes from "./passRoutes.js";
import registrationRoutes from "./registrationRoutes.js";
import { resolvePosterPath } from "../services/uploadService.js";

const router = Router();

router.use("/health", healthRoutes);
router.use("/auth", authRoutes);
router.use("/events", eventRoutes);
router.use("/registrations", registrationRoutes);
router.use("/passes", passRoutes);
router.use("/attendance", attendanceRoutes);
router.use("/admin", adminRoutes);
router.use("/notifications", notificationRoutes);

router.get("/uploads/posters/:filename", (req, res, next) => {
  try {
    const { fullPath, mime } = resolvePosterPath(req.params.filename);
    res.setHeader("Content-Type", mime);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.sendFile(fullPath);
  } catch (error) {
    next(error);
  }
});

export default router;
