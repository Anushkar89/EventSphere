import { Router } from "express";
import {
  downloadTicket,
  generatePass,
  getPassDetails,
  listMyPasses,
  validatePass,
} from "../controllers/passController.js";
import { authenticate, authorizeRoles } from "../middleware/authMiddleware.js";

const router = Router();

router.post(
  "/generate",
  authenticate,
  authorizeRoles("PARTICIPANT"),
  generatePass
);
router.post(
  "/validate",
  authenticate,
  authorizeRoles("VOLUNTEER", "ORGANIZER", "ADMIN"),
  validatePass
);
router.get(
  "/mine",
  authenticate,
  authorizeRoles("PARTICIPANT"),
  listMyPasses
);
router.get(
  "/:id/ticket",
  authenticate,
  authorizeRoles("PARTICIPANT"),
  downloadTicket
);
router.get(
  "/:id",
  authenticate,
  authorizeRoles("PARTICIPANT", "ORGANIZER", "ADMIN"),
  getPassDetails
);

export default router;
