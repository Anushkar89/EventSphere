import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { pool } from "../config/database.js";
import env from "../config/env.js";
import { createHttpError } from "../middleware/errorHandler.js";

const ALL_ROLES = ["PARTICIPANT", "ORGANIZER", "VOLUNTEER", "ADMIN"];
const SELF_REGISTRATION_ROLES = new Set([
  "PARTICIPANT",
  "ORGANIZER",
  "VOLUNTEER",
]);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const requirePool = () => {
  if (!pool) {
    throw createHttpError(503, "Database is not configured.");
  }
  return pool;
};

const requireJwtSecret = () => {
  if (!env.jwtSecret || env.jwtSecret.length < 32) {
    throw createHttpError(500, "Authentication service is not configured.");
  }
  return env.jwtSecret;
};

const getSaltRounds = () => {
  const parsed = env.bcryptSaltRounds;
  if (Number.isInteger(parsed) && parsed >= 10 && parsed <= 14) {
    return parsed;
  }
  return 12;
};

const toPublicUser = (row) => ({
  id: row.id,
  fullName: row.full_name,
  email: row.email,
  role: row.role,
  isActive: row.is_active,
  createdAt: row.created_at,
});

const normalizeEmail = (email) => email.trim().toLowerCase();

const signAccessToken = (user) => {
  const secret = requireJwtSecret();
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
    },
    secret,
    {
      expiresIn: env.jwtExpiresIn,
      algorithm: "HS256",
    }
  );
};

const verifyAccessToken = (token) => {
  const secret = requireJwtSecret();
  try {
    return jwt.verify(token, secret, { algorithms: ["HS256"] });
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      throw createHttpError(401, "Authentication token has expired.");
    }
    throw createHttpError(401, "Invalid authentication token.");
  }
};

const validateRegistrationInput = (input = {}) => {
  const fullName =
    typeof input.fullName === "string" ? input.fullName.trim() : "";
  const rawEmail = typeof input.email === "string" ? input.email : "";
  const email = normalizeEmail(rawEmail);
  const password = typeof input.password === "string" ? input.password : "";
  const role =
    typeof input.role === "string" ? input.role.trim().toUpperCase() : "";

  if (!fullName || fullName.length < 2) {
    throw createHttpError(400, "Full name must be at least 2 characters.");
  }
  if (fullName.length > 120) {
    throw createHttpError(400, "Full name must not exceed 120 characters.");
  }
  if (!email || !EMAIL_REGEX.test(email)) {
    throw createHttpError(400, "Please provide a valid email address.");
  }
  if (email.length > 255) {
    throw createHttpError(400, "Email address must not exceed 255 characters.");
  }
  if (!password || password.length < 8) {
    throw createHttpError(400, "Password must be at least 8 characters.");
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    throw createHttpError(400, "Password must not exceed 72 bytes.");
  }
  if (role === "ADMIN") {
    throw createHttpError(
      403,
      "Administrator accounts cannot be self-registered."
    );
  }
  if (!SELF_REGISTRATION_ROLES.has(role)) {
    throw createHttpError(
      400,
      "Role must be PARTICIPANT, ORGANIZER, or VOLUNTEER."
    );
  }

  return { fullName, email, password, role };
};

const validateLoginInput = (input = {}) => {
  const rawEmail = typeof input.email === "string" ? input.email : "";
  const email = normalizeEmail(rawEmail);
  const password = typeof input.password === "string" ? input.password : "";

  if (!email || !EMAIL_REGEX.test(email)) {
    throw createHttpError(400, "Please provide a valid email address.");
  }
  if (!password) {
    throw createHttpError(400, "Password is required.");
  }

  return { email, password };
};

const registerUser = async (input) => {
  const db = requirePool();
  requireJwtSecret();
  const { fullName, email, password, role } = validateRegistrationInput(input);

  const existing = await db.query(
    "SELECT id FROM users WHERE LOWER(email) = $1",
    [email]
  );

  if (existing.rowCount > 0) {
    throw createHttpError(409, "An account with this email already exists.");
  }

  const passwordHash = await bcrypt.hash(password, getSaltRounds());

  let inserted;
  try {
    inserted = await db.query(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, full_name, email, role, is_active, created_at`,
      [fullName, email, passwordHash, role]
    );
  } catch (error) {
    if (error?.code === "23505") {
      throw createHttpError(409, "An account with this email already exists.");
    }
    throw error;
  }

  const user = toPublicUser(inserted.rows[0]);
  const token = signAccessToken(user);

  return { token, user };
};

const loginUser = async (input) => {
  const db = requirePool();
  requireJwtSecret();
  const { email, password } = validateLoginInput(input);

  const result = await db.query(
    `SELECT id, full_name, email, password_hash, role, is_active, created_at
     FROM users
     WHERE LOWER(email) = $1`,
    [email]
  );

  if (result.rowCount === 0) {
    throw createHttpError(401, "Invalid email or password.");
  }

  const row = result.rows[0];
  const passwordMatches = await bcrypt.compare(password, row.password_hash);

  if (!passwordMatches) {
    throw createHttpError(401, "Invalid email or password.");
  }

  if (!row.is_active) {
    throw createHttpError(403, "This account has been deactivated.");
  }

  const user = toPublicUser(row);
  const token = signAccessToken(user);

  return { token, user };
};

const getUserById = async (userId) => {
  const db = requirePool();
  const result = await db.query(
    `SELECT id, full_name, email, role, is_active, created_at
     FROM users
     WHERE id = $1`,
    [userId]
  );

  if (result.rowCount === 0) {
    return null;
  }

  return toPublicUser(result.rows[0]);
};

const updateUserProfile = async (userId, input = {}) => {
  const db = requirePool();
  const fullName =
    typeof input.fullName === "string" ? input.fullName.trim() : "";

  if (!fullName || fullName.length < 2) {
    throw createHttpError(400, "Full name must be at least 2 characters.");
  }
  if (fullName.length > 120) {
    throw createHttpError(400, "Full name must not exceed 120 characters.");
  }

  const result = await db.query(
    `UPDATE users
     SET full_name = $1
     WHERE id = $2
     RETURNING id, full_name, email, role, is_active, created_at`,
    [fullName, userId]
  );

  if (result.rowCount === 0) {
    throw createHttpError(404, "User account not found.");
  }

  return toPublicUser(result.rows[0]);
};

const changeUserPassword = async (userId, input = {}) => {
  const db = requirePool();
  const currentPassword =
    typeof input.currentPassword === "string" ? input.currentPassword : "";
  const newPassword =
    typeof input.newPassword === "string" ? input.newPassword : "";

  if (!currentPassword) {
    throw createHttpError(400, "Current password is required.");
  }
  if (!newPassword || newPassword.length < 8) {
    throw createHttpError(400, "New password must be at least 8 characters.");
  }
  if (Buffer.byteLength(newPassword, "utf8") > 72) {
    throw createHttpError(400, "New password must not exceed 72 bytes.");
  }
  if (currentPassword === newPassword) {
    throw createHttpError(
      400,
      "New password must be different from your current password."
    );
  }

  const result = await db.query(
    "SELECT id, password_hash FROM users WHERE id = $1",
    [userId]
  );
  if (result.rowCount === 0) {
    throw createHttpError(404, "User account not found.");
  }

  const matches = await bcrypt.compare(
    currentPassword,
    result.rows[0].password_hash
  );
  if (!matches) {
    throw createHttpError(401, "Current password is incorrect.");
  }

  const nextHash = await bcrypt.hash(newPassword, getSaltRounds());
  await db.query("UPDATE users SET password_hash = $1 WHERE id = $2", [
    nextHash,
    userId,
  ]);

  return { changed: true };
};

export {
  ALL_ROLES,
  SELF_REGISTRATION_ROLES,
  registerUser,
  loginUser,
  getUserById,
  updateUserProfile,
  changeUserPassword,
  verifyAccessToken,
};
