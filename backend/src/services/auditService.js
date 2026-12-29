import { pool } from "../config/database.js";
import { createHttpError } from "../middleware/errorHandler.js";

const requirePool = () => {
  if (!pool) {
    throw createHttpError(503, "Database is not configured.");
  }
  return pool;
};

const recordAuditLog = async ({
  actorId = null,
  action,
  entityType,
  entityId = null,
  details = {},
}) => {
  if (!pool || !action || !entityType) {
    return null;
  }
  try {
    const safeDetails =
      details && typeof details === "object" && !Array.isArray(details)
        ? details
        : {};
    const result = await pool.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       RETURNING id`,
      [actorId, String(action).slice(0, 80), String(entityType).slice(0, 50), entityId, JSON.stringify(safeDetails)]
    );
    return result.rows[0]?.id || null;
  } catch {
    return null;
  }
};

const listAuditLogs = async (query = {}) => {
  const db = requirePool();
  const page = Math.max(1, Number.parseInt(String(query.page || "1"), 10) || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(String(query.limit || "25"), 10) || 25)
  );
  const offset = (page - 1) * limit;

  const conditions = [];
  const params = [];

  if (typeof query.action === "string" && query.action.trim()) {
    params.push(query.action.trim().toUpperCase());
    conditions.push(`UPPER(a.action) = $${params.length}`);
  }

  if (typeof query.entityType === "string" && query.entityType.trim()) {
    params.push(query.entityType.trim().toUpperCase());
    conditions.push(`UPPER(a.entity_type) = $${params.length}`);
  }

  if (typeof query.search === "string" && query.search.trim()) {
    params.push(`%${query.search.trim()}%`);
    const idx = params.length;
    conditions.push(
      `(a.action ILIKE $${idx} OR a.entity_type ILIKE $${idx} OR COALESCE(u.full_name, '') ILIKE $${idx} OR COALESCE(u.email, '') ILIKE $${idx})`
    );
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countResult = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM audit_logs a
     LEFT JOIN users u ON u.id = a.actor_id
     ${whereClause}`,
    params
  );

  const listParams = [...params, limit, offset];
  const result = await db.query(
    `SELECT
       a.id,
       a.actor_id,
       u.full_name AS actor_name,
       u.email AS actor_email,
       u.role AS actor_role,
       a.action,
       a.entity_type,
       a.entity_id,
       a.details,
       a.created_at
     FROM audit_logs a
     LEFT JOIN users u ON u.id = a.actor_id
     ${whereClause}
     ORDER BY a.created_at DESC
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams
  );

  const total = countResult.rows[0].total;
  return {
    logs: result.rows.map((row) => ({
      id: row.id,
      actorId: row.actor_id,
      actorName: row.actor_name || "System",
      actorEmail: row.actor_email || "",
      actorRole: row.actor_role || "",
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      details: row.details || {},
      createdAt: row.created_at,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

export { recordAuditLog, listAuditLogs };
