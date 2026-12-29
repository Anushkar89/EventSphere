import { Router } from "express";
import {
  getAuditLogs,
  getUsers,
  overview,
  setUserRole,
  setUserStatus,
} from "../controllers/adminController.js";
import { authenticate, authorizeRoles } from "../middleware/authMiddleware.js";

const router = Router();

router.use(authenticate, authorizeRoles("ADMIN"));

router.get("/overview", overview);
router.get("/users", getUsers);
router.patch("/users/:id/status", setUserStatus);
router.patch("/users/:id/role", setUserRole);
router.get("/audit-logs", getAuditLogs);

export default router;
