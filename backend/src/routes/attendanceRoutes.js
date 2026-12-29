import { Router } from "express";
import {
  checkInManual,
  checkInQr,
  listAssignedEvents,
  lookupRegistration,
  recentCheckIns,
} from "../controllers/attendanceController.js";
import { authenticate, authorizeRoles } from "../middleware/authMiddleware.js";

const router = Router();

router.get(
  "/assigned-events",
  authenticate,
  authorizeRoles("VOLUNTEER"),
  listAssignedEvents
);
router.get(
  "/lookup",
  authenticate,
  authorizeRoles("VOLUNTEER", "ORGANIZER", "ADMIN"),
  lookupRegistration
);
router.get(
  "/recent",
  authenticate,
  authorizeRoles("VOLUNTEER", "ORGANIZER", "ADMIN"),
  recentCheckIns
);
router.post(
  "/check-in",
  authenticate,
  authorizeRoles("VOLUNTEER", "ORGANIZER", "ADMIN"),
  checkInQr
);
router.post(
  "/manual-check-in",
  authenticate,
  authorizeRoles("VOLUNTEER", "ORGANIZER", "ADMIN"),
  checkInManual
);

export default router;
