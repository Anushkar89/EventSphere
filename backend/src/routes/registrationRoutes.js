import { Router } from "express";
import {
  cancelMyRegistration,
  getRegistrationDetails,
  listMyRegistrations,
  registerForEvent,
} from "../controllers/registrationController.js";
import { authenticate, authorizeRoles } from "../middleware/authMiddleware.js";

const router = Router();

router.post(
  "/",
  authenticate,
  authorizeRoles("PARTICIPANT"),
  registerForEvent
);
router.get(
  "/mine",
  authenticate,
  authorizeRoles("PARTICIPANT"),
  listMyRegistrations
);
router.get(
  "/:id",
  authenticate,
  authorizeRoles("PARTICIPANT", "ORGANIZER", "ADMIN"),
  getRegistrationDetails
);
router.patch(
  "/:id/cancel",
  authenticate,
  authorizeRoles("PARTICIPANT", "ADMIN"),
  cancelMyRegistration
);

export default router;
