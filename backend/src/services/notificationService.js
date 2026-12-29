import { pool } from "../config/database.js";
import { createHttpError } from "../middleware/errorHandler.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const requirePool = () => {
  if (!pool) {
    throw createHttpError(503, "Database is not configured.");
  }
  return pool;
};

const createNotification = async ({
  userId,
  type = "INFO",
  title,
  message,
  relatedEventId = null,
}) => {
  if (!pool || !userId || !title || !message) {
    return null;
  }
  try {
    const result = await pool.query(
      `INSERT INTO notifications (user_id, type, title, message, related_event_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [
        userId,
        String(type).slice(0, 50),
        String(title).slice(0, 160),
        String(message).slice(0, 2000),
        relatedEventId,
      ]
    );
    return result.rows[0]?.id || null;
  } catch {
    return null;
  }
};

const listUserNotifications = async (userId, query = {}) => {
  const db = requirePool();
  const limit = Math.min(
    50,
    Math.max(1, Number.parseInt(String(query.limit || "20"), 10) || 20)
  );
  const unreadOnly = query.unreadOnly === "true";

  const countResult = await db.query(
    "SELECT COUNT(*)::int AS unread FROM notifications WHERE user_id = $1 AND is_read = FALSE",
    [userId]
  );

  const result = await db.query(
    `SELECT
       id,
       type,
       title,
       message,
       is_read,
       related_event_id,
       created_at
     FROM notifications
     WHERE user_id = $1 ${unreadOnly ? "AND is_read = FALSE" : ""}
     ORDER BY created_at DESC
     LIMIT $2`,
    [userId, limit]
  );

  return {
    unreadCount: countResult.rows[0].unread,
    notifications: result.rows.map((row) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      message: row.message,
      isRead: row.is_read,
      relatedEventId: row.related_event_id,
      createdAt: row.created_at,
    })),
  };
};

const markNotificationRead = async (notificationId, userId) => {
  if (typeof notificationId !== "string" || !UUID_REGEX.test(notificationId)) {
    throw createHttpError(400, "Invalid notification ID.");
  }
  const db = requirePool();
  const result = await db.query(
    `UPDATE notifications
     SET is_read = TRUE
     WHERE id = $1 AND user_id = $2
     RETURNING id, is_read`,
    [notificationId, userId]
  );
  if (result.rowCount === 0) {
    throw createHttpError(404, "Notification not found.");
  }
  return { id: notificationId, isRead: true };
};

const markAllNotificationsRead = async (userId) => {
  const db = requirePool();
  const result = await db.query(
    "UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE",
    [userId]
  );
  return { updated: result.rowCount };
};

export {
  createNotification,
  listUserNotifications,
  markNotificationRead,
  markAllNotificationsRead,
};
