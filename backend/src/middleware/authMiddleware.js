import { getUserById, verifyAccessToken } from "../services/authService.js";
import { createHttpError } from "./errorHandler.js";

const extractBearerToken = (authHeader) => {
  if (!authHeader || typeof authHeader !== "string") {
    return null;
  }

  const parts = authHeader.trim().split(" ");
  if (parts.length !== 2 || parts[0] !== "Bearer" || !parts[1]) {
    return null;
  }

  return parts[1];
};

const authenticate = async (req, res, next) => {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      throw createHttpError(401, "Authentication token is required.");
    }

    const payload = verifyAccessToken(token);
    if (!payload?.sub) {
      throw createHttpError(401, "Invalid authentication token.");
    }

    const user = await getUserById(payload.sub);
    if (!user || !user.isActive) {
      throw createHttpError(401, "User account is unavailable.");
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

const optionalAuthenticate = async (req, res, next) => {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return next();
    }

    const payload = verifyAccessToken(token);
    if (!payload?.sub) {
      return next();
    }

    const user = await getUserById(payload.sub);
    if (user && user.isActive) {
      req.user = user;
    }
    return next();
  } catch {
    return next();
  }
};

const authorizeRoles = (...allowedRoles) => {
  const normalized = allowedRoles.map((role) => role.toUpperCase());

  return (req, res, next) => {
    if (!req.user) {
      return next(createHttpError(401, "Authentication is required."));
    }

    if (!normalized.includes(req.user.role)) {
      return next(
        createHttpError(
          403,
          "You do not have permission to access this resource."
        )
      );
    }

    return next();
  };
};

export { authenticate, optionalAuthenticate, authorizeRoles };
