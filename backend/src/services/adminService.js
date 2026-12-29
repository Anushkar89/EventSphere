import { pool } from "../config/database.js";
import { createHttpError } from "../middleware/errorHandler.js";
import { recordAuditLog } from "./auditService.js";
import { getEmailServiceStatus } from "./emailService.js";
import { createNotification } from "./notificationService.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALL_ROLES = new Set(["PARTICIPANT", "ORGANIZER", "VOLUNTEER", "ADMIN"]);

const requirePool = () => {
  if (!pool) {
    throw createHttpError(503, "Database is not configured.");
  }
  return pool;
};

const assertValidUuid = (id, label = "ID") => {
  if (typeof id !== "string" || !UUID_REGEX.test(id)) {
    throw createHttpError(400, `Invalid ${label}.`);
  }
};

const getAdminOverview = async () => {
  const db = requirePool();

  const [
    userStatsRes,
    eventStatsRes,
    regStatsRes,
    attStatsRes,
    recentUsersRes,
    recentEventsRes,
    categoryDistRes,
    growthTrendRes,
  ] = await Promise.all([
    db.query(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE role = 'PARTICIPANT')::int AS participants,
        COUNT(*) FILTER (WHERE role = 'ORGANIZER')::int AS organizers,
        COUNT(*) FILTER (WHERE role = 'VOLUNTEER')::int AS volunteers,
        COUNT(*) FILTER (WHERE role = 'ADMIN')::int AS admins,
        COUNT(*) FILTER (WHERE is_active = TRUE)::int AS active_users
      FROM users
    `),
    db.query(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status = 'PUBLISHED')::int AS published,
        COUNT(*) FILTER (WHERE status = 'DRAFT')::int AS drafts,
        COUNT(*) FILTER (WHERE status = 'CANCELLED')::int AS cancelled,
        COUNT(*) FILTER (WHERE status = 'COMPLETED')::int AS completed
      FROM events
    `),
    db.query(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status = 'CONFIRMED')::int AS confirmed,
        COUNT(*) FILTER (WHERE status = 'WAITLISTED')::int AS waitlisted,
        COUNT(*) FILTER (WHERE status = 'CANCELLED')::int AS cancelled
      FROM registrations
    `),
    db.query(`SELECT COUNT(*)::int AS total_checked_in FROM attendance`),
    db.query(`
      SELECT id, full_name, email, role, is_active, created_at
      FROM users
      ORDER BY created_at DESC
      LIMIT 6
    `),
    db.query(`
      SELECT
        e.id,
        e.title,
        e.category,
        e.status,
        e.start_time,
        e.capacity,
        u.full_name AS organizer_name,
        COALESCE(r.confirmed_count, 0)::int AS registered_count
      FROM events e
      JOIN users u ON u.id = e.organizer_id
      LEFT JOIN (
        SELECT event_id, COUNT(*)::int AS confirmed_count
        FROM registrations
        WHERE status = 'CONFIRMED'
        GROUP BY event_id
      ) r ON r.event_id = e.id
      ORDER BY e.created_at DESC
      LIMIT 6
    `),
    db.query(`
      SELECT category, COUNT(*)::int AS count
      FROM events
      GROUP BY category
      ORDER BY count DESC, category ASC
      LIMIT 8
    `),
    db.query(`
      SELECT
        TO_CHAR(d.day, 'YYYY-MM-DD') AS date,
        COALESCE(u_cnt.cnt, 0)::int AS users,
        COALESCE(r_cnt.cnt, 0)::int AS registrations,
        COALESCE(a_cnt.cnt, 0)::int AS check_ins
      FROM GENERATE_SERIES(
        CURRENT_DATE - INTERVAL '13 days',
        CURRENT_DATE,
        INTERVAL '1 day'
      ) AS d(day)
      LEFT JOIN (
        SELECT DATE(created_at) AS day, COUNT(*)::int AS cnt
        FROM users
        GROUP BY DATE(created_at)
      ) u_cnt ON u_cnt.day = d.day
      LEFT JOIN (
        SELECT DATE(registered_at) AS day, COUNT(*)::int AS cnt
        FROM registrations
        GROUP BY DATE(registered_at)
      ) r_cnt ON r_cnt.day = d.day
      LEFT JOIN (
        SELECT DATE(checked_in_at) AS day, COUNT(*)::int AS cnt
        FROM attendance
        GROUP BY DATE(checked_in_at)
      ) a_cnt ON a_cnt.day = d.day
      ORDER BY d.day ASC
    `),
  ]);

  const u = userStatsRes.rows[0];
  const e = eventStatsRes.rows[0];
  const r = regStatsRes.rows[0];
  const totalCheckedIn = attStatsRes.rows[0].total_checked_in;
  const attendanceRate =
    r.confirmed > 0
      ? Math.round((totalCheckedIn / r.confirmed) * 1000) / 10
      : 0;

  return {
    users: {
      total: u.total,
      participants: u.participants,
      organizers: u.organizers,
      volunteers: u.volunteers,
      admins: u.admins,
      active: u.active_users,
    },
    events: {
      total: e.total,
      published: e.published,
      drafts: e.drafts,
      cancelled: e.cancelled,
      completed: e.completed,
    },
    registrations: {
      total: r.total,
      confirmed: r.confirmed,
      waitlisted: r.waitlisted,
      cancelled: r.cancelled,
    },
    attendance: {
      totalCheckedIn,
      attendanceRate,
    },
    userDistribution: [
      { name: "Participants", value: u.participants },
      { name: "Organisers", value: u.organizers },
      { name: "Volunteers", value: u.volunteers },
      { name: "Admins", value: u.admins },
    ],
    categoryDistribution: categoryDistRes.rows,
    activityTrend: growthTrendRes.rows,
    recentUsers: recentUsersRes.rows.map((row) => ({
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      role: row.role,
      isActive: row.is_active,
      createdAt: row.created_at,
    })),
    recentEvents: recentEventsRes.rows.map((row) => ({
      id: row.id,
      title: row.title,
      category: row.category,
      status: row.status,
      startTime: row.start_time,
      capacity: row.capacity,
      organizerName: row.organizer_name,
      registeredCount: row.registered_count,
    })),
    services: {
      email: getEmailServiceStatus(),
    },
  };
};

const listUsers = async (query = {}) => {
  const db = requirePool();
  const page = Math.max(1, Number.parseInt(String(query.page || "1"), 10) || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(String(query.limit || "20"), 10) || 20)
  );
  const offset = (page - 1) * limit;

  const conditions = [];
  const params = [];

  if (typeof query.role === "string" && query.role.trim()) {
    const upperRole = query.role.trim().toUpperCase();
    if (!ALL_ROLES.has(upperRole)) {
      throw createHttpError(400, "Invalid role filter.");
    }
    params.push(upperRole);
    conditions.push(`u.role = $${params.length}`);
  }

  if (query.status === "active") {
    conditions.push("u.is_active = TRUE");
  } else if (query.status === "inactive") {
    conditions.push("u.is_active = FALSE");
  }

  if (typeof query.search === "string" && query.search.trim()) {
    params.push(`%${query.search.trim()}%`);
    const idx = params.length;
    conditions.push(`(u.full_name ILIKE $${idx} OR u.email ILIKE $${idx})`);
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countResult = await db.query(
    `SELECT COUNT(*)::int AS total FROM users u ${whereClause}`,
    params
  );

  const listParams = [...params, limit, offset];
  const result = await db.query(
    `SELECT
       u.id,
       u.full_name,
       u.email,
       u.role,
       u.is_active,
       u.created_at,
       COALESCE(r_cnt.cnt, 0)::int AS registration_count,
       COALESCE(e_cnt.cnt, 0)::int AS event_count
     FROM users u
     LEFT JOIN (
       SELECT participant_id, COUNT(*)::int AS cnt
       FROM registrations
       GROUP BY participant_id
     ) r_cnt ON r_cnt.participant_id = u.id
     LEFT JOIN (
       SELECT organizer_id, COUNT(*)::int AS cnt
       FROM events
       GROUP BY organizer_id
     ) e_cnt ON e_cnt.organizer_id = u.id
     ${whereClause}
     ORDER BY u.created_at DESC
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams
  );

  const total = countResult.rows[0].total;
  return {
    users: result.rows.map((row) => ({
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      role: row.role,
      isActive: row.is_active,
      createdAt: row.created_at,
      registrationCount: row.registration_count,
      eventCount: row.event_count,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

const updateUserStatus = async (targetUserId, input = {}, actor) => {
  assertValidUuid(targetUserId, "user ID");
  if (typeof input?.isActive !== "boolean") {
    throw createHttpError(400, "isActive must be a boolean.");
  }

  const db = requirePool();
  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const targetRes = await client.query(
      "SELECT id, full_name, email, role, is_active FROM users WHERE id = $1 FOR UPDATE",
      [targetUserId]
    );
    if (targetRes.rowCount === 0) {
      throw createHttpError(404, "User not found.");
    }
    const target = targetRes.rows[0];

    if (!input.isActive && target.id === actor.id) {
      throw createHttpError(
        409,
        "You cannot deactivate your own administrator account."
      );
    }

    if (!input.isActive && target.role === "ADMIN" && target.is_active) {
      const adminCountRes = await client.query(
        "SELECT COUNT(*)::int AS cnt FROM users WHERE role = 'ADMIN' AND is_active = TRUE"
      );
      if (adminCountRes.rows[0].cnt <= 1) {
        throw createHttpError(
          409,
          "Cannot deactivate the last active administrator account."
        );
      }
    }

    await client.query("UPDATE users SET is_active = $1 WHERE id = $2", [
      input.isActive,
      targetUserId,
    ]);
    await client.query("COMMIT");

    await recordAuditLog({
      actorId: actor.id,
      action: input.isActive ? "USER_ACTIVATED" : "USER_DEACTIVATED",
      entityType: "USER",
      entityId: targetUserId,
      details: { targetEmail: target.email, previousState: target.is_active },
    });

    await createNotification({
      userId: targetUserId,
      type: "ACCOUNT",
      title: input.isActive ? "Account Activated" : "Account Deactivated",
      message: input.isActive
        ? "Your EventSphere account has been activated by an administrator."
        : "Your EventSphere account has been deactivated by an administrator.",
    });

    return {
      id: target.id,
      fullName: target.full_name,
      email: target.email,
      role: target.role,
      isActive: input.isActive,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const updateUserRole = async (targetUserId, input = {}, actor) => {
  assertValidUuid(targetUserId, "user ID");
  const nextRole =
    typeof input?.role === "string" ? input.role.trim().toUpperCase() : "";
  if (!ALL_ROLES.has(nextRole)) {
    throw createHttpError(
      400,
      "Role must be PARTICIPANT, ORGANIZER, VOLUNTEER, or ADMIN."
    );
  }

  const db = requirePool();
  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const targetRes = await client.query(
      "SELECT id, full_name, email, role, is_active FROM users WHERE id = $1 FOR UPDATE",
      [targetUserId]
    );
    if (targetRes.rowCount === 0) {
      throw createHttpError(404, "User not found.");
    }
    const target = targetRes.rows[0];

    if (target.id === actor.id && nextRole !== "ADMIN") {
      throw createHttpError(
        409,
        "You cannot remove your own administrator role."
      );
    }

    if (target.role === "ADMIN" && nextRole !== "ADMIN" && target.is_active) {
      const adminCountRes = await client.query(
        "SELECT COUNT(*)::int AS cnt FROM users WHERE role = 'ADMIN' AND is_active = TRUE"
      );
      if (adminCountRes.rows[0].cnt <= 1) {
        throw createHttpError(
          409,
          "Cannot demote the last active administrator account."
        );
      }
    }

    await client.query("UPDATE users SET role = $1 WHERE id = $2", [
      nextRole,
      targetUserId,
    ]);
    await client.query("COMMIT");

    await recordAuditLog({
      actorId: actor.id,
      action: "USER_ROLE_CHANGED",
      entityType: "USER",
      entityId: targetUserId,
      details: {
        targetEmail: target.email,
        previousRole: target.role,
        newRole: nextRole,
      },
    });

    await createNotification({
      userId: targetUserId,
      type: "ACCOUNT",
      title: "Account Role Updated",
      message: `Your EventSphere account role has been updated to ${nextRole}.`,
    });

    return {
      id: target.id,
      fullName: target.full_name,
      email: target.email,
      role: nextRole,
      isActive: target.is_active,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export {
  getAdminOverview,
  listUsers,
  updateUserStatus,
  updateUserRole,
};
