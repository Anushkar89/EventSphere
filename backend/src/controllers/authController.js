import {
  changeUserPassword,
  loginUser,
  registerUser,
  updateUserProfile,
} from "../services/authService.js";
import { recordAuditLog } from "../services/auditService.js";
import { sendEmail } from "../services/emailService.js";
import { createNotification } from "../services/notificationService.js";

const register = async (req, res, next) => {
  try {
    const result = await registerUser(req.body);
    await recordAuditLog({
      actorId: result.user.id,
      action: "USER_REGISTERED",
      entityType: "USER",
      entityId: result.user.id,
      details: { role: result.user.role },
    });
    await createNotification({
      userId: result.user.id,
      type: "WELCOME",
      title: "Welcome to EventSphere",
      message: `Your ${result.user.role} account is ready. Explore published events or open your dashboard to get started.`,
    });
    sendEmail({
      to: result.user.email,
      subject: "Welcome to EventSphere",
      heading: `Welcome, ${result.user.fullName}`,
      lines: [
        `Your EventSphere account (${result.user.role}) has been created successfully.`,
        "You can now sign in to access your role dashboard and explore events.",
      ],
    }).catch(() => {});

    res.status(201).json({
      message: "Account created successfully.",
      token: result.token,
      user: result.user,
    });
  } catch (error) {
    next(error);
  }
};

const login = async (req, res, next) => {
  try {
    const result = await loginUser(req.body);
    res.status(200).json({
      message: "Signed in successfully.",
      token: result.token,
      user: result.user,
    });
  } catch (error) {
    next(error);
  }
};

const getMe = (req, res) => {
  res.status(200).json({
    user: req.user,
  });
};

const updateProfile = async (req, res, next) => {
  try {
    const user = await updateUserProfile(req.user.id, req.body);
    await recordAuditLog({
      actorId: req.user.id,
      action: "PROFILE_UPDATED",
      entityType: "USER",
      entityId: req.user.id,
      details: { fullName: user.fullName },
    });
    res.status(200).json({
      message: "Profile updated successfully.",
      user,
    });
  } catch (error) {
    next(error);
  }
};

const changePassword = async (req, res, next) => {
  try {
    await changeUserPassword(req.user.id, req.body);
    await recordAuditLog({
      actorId: req.user.id,
      action: "PASSWORD_CHANGED",
      entityType: "USER",
      entityId: req.user.id,
    });
    await createNotification({
      userId: req.user.id,
      type: "SECURITY",
      title: "Password Changed",
      message: "Your EventSphere account password was updated successfully.",
    });
    res.status(200).json({
      message: "Password changed successfully.",
    });
  } catch (error) {
    next(error);
  }
};

const checkRoleAccess = (req, res) => {
  res.status(200).json({
    message: "Access granted.",
    role: req.user.role,
    userId: req.user.id,
  });
};

export {
  register,
  login,
  getMe,
  updateProfile,
  changePassword,
  checkRoleAccess,
};
