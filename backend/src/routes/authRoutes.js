import { Router } from "express";
import {
  changePassword,
  checkRoleAccess,
  getMe,
  login,
  register,
  updateProfile,
} from "../controllers/authController.js";
import { authenticate, authorizeRoles } from "../middleware/authMiddleware.js";
import { authLimiter } from "../middleware/rateLimiter.js";

const router = Router();

router.post("/register", authLimiter, register);
router.post("/login", authLimiter, login);
router.get("/me", authenticate, getMe);
router.patch("/profile", authenticate, updateProfile);
router.patch("/password", authenticate, changePassword);

router.get(
  "/roles/participant",
  authenticate,
  authorizeRoles("PARTICIPANT"),
  checkRoleAccess
);
router.get(
  "/roles/organizer",
  authenticate,
  authorizeRoles("ORGANIZER"),
  checkRoleAccess
);
router.get(
  "/roles/volunteer",
  authenticate,
  authorizeRoles("VOLUNTEER"),
  checkRoleAccess
);
router.get(
  "/roles/admin",
  authenticate,
  authorizeRoles("ADMIN"),
  checkRoleAccess
);

export default router;
