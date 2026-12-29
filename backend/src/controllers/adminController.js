import {
  getAdminOverview,
  listUsers,
  updateUserRole,
  updateUserStatus,
} from "../services/adminService.js";
import { listAuditLogs } from "../services/auditService.js";

const overview = async (req, res, next) => {
  try {
    const data = await getAdminOverview();
    res.status(200).json(data);
  } catch (error) {
    next(error);
  }
};

const getUsers = async (req, res, next) => {
  try {
    const data = await listUsers(req.query);
    res.status(200).json(data);
  } catch (error) {
    next(error);
  }
};

const setUserStatus = async (req, res, next) => {
  try {
    const user = await updateUserStatus(req.params.id, req.body, req.user);
    res.status(200).json({
      message: user.isActive
        ? "User account activated."
        : "User account deactivated.",
      user,
    });
  } catch (error) {
    next(error);
  }
};

const setUserRole = async (req, res, next) => {
  try {
    const user = await updateUserRole(req.params.id, req.body, req.user);
    res.status(200).json({
      message: "User role updated successfully.",
      user,
    });
  } catch (error) {
    next(error);
  }
};

const getAuditLogs = async (req, res, next) => {
  try {
    const data = await listAuditLogs(req.query);
    res.status(200).json(data);
  } catch (error) {
    next(error);
  }
};

export { overview, getUsers, setUserStatus, setUserRole, getAuditLogs };
