import { pool } from "../config/database.js";
import { createHttpError } from "../middleware/errorHandler.js";
import { recordAuditLog } from "./auditService.js";
import { sendEmail } from "./emailService.js";
import { createNotification } from "./notificationService.js";
import { deletePosterFile, savePosterFile } from "./uploadService.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_STATUSES = new Set(["DRAFT", "PUBLISHED", "CANCELLED", "COMPLETED"]);
const CREATE_STATUSES = new Set(["DRAFT", "PUBLISHED"]);
const SORT_CLAUSES = {
  date_asc: "e.start_time ASC, e.created_at DESC",
  date_desc: "e.start_time DESC, e.created_at DESC",
  newest: "e.created_at DESC",
  title_asc: "LOWER(e.title) ASC, e.start_time ASC",
  capacity_desc: "e.capacity DESC, e.start_time ASC",
};

const requirePool = () => {
  if (!pool) {
    throw createHttpError(503, "Database is not configured.");
  }
  return pool;
};

const assertValidUuid = (id, label = "event ID") => {
  if (typeof id !== "string" || !UUID_REGEX.test(id)) {
    throw createHttpError(400, `Invalid ${label}.`);
  }
};

const toEventResponse = (row) => {
  const registeredCount = Number(row.registered_count || 0);
  const waitlistCount = Number(row.waitlist_count || 0);
  return {
    id: row.id,
    organizerId: row.organizer_id,
    organizerName: row.organizer_name || "",
    title: row.title,
    description: row.description,
    category: row.category,
    venue: row.venue,
    location: row.location,
    posterUrl: row.poster_url || null,
    hasUploadedPoster: Boolean(row.poster_storage_key),
    startTime: row.start_time,
    endTime: row.end_time,
    capacity: row.capacity,
    registeredCount,
    waitlistCount,
    volunteerCount: Number(row.volunteer_count || 0),
    availableSeats: Math.max(0, row.capacity - registeredCount),
    registrationDeadline: row.registration_deadline || null,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

const parseRequiredText = (value, fieldName, minLen, maxLen) => {
  if (typeof value !== "string") {
    throw createHttpError(400, `${fieldName} is required.`);
  }
  const trimmed = value.trim();
  if (trimmed.length < minLen) {
    throw createHttpError(
      400,
      `${fieldName} must be at least ${minLen} characters.`
    );
  }
  if (trimmed.length > maxLen) {
    throw createHttpError(
      400,
      `${fieldName} must not exceed ${maxLen} characters.`
    );
  }
  return trimmed;
};

const parseOptionalDescription = (value) => {
  if (value === undefined || value === null) {
    return "";
  }
  if (typeof value !== "string") {
    throw createHttpError(400, "Description must be text.");
  }
  const trimmed = value.trim();
  if (trimmed.length > 5000) {
    throw createHttpError(400, "Description must not exceed 5000 characters.");
  }
  return trimmed;
};

const parseValidTimestamp = (value, fieldName) => {
  if (value === undefined || value === null || value === "") {
    throw createHttpError(400, `${fieldName} is required.`);
  }
  if (typeof value !== "string" && !(value instanceof Date)) {
    throw createHttpError(400, `${fieldName} must be a valid date and time.`);
  }
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw createHttpError(400, `${fieldName} must be a valid date and time.`);
  }
  return parsed;
};

const parseOptionalTimestamp = (value, fieldName) => {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  return parseValidTimestamp(value, fieldName);
};

const parseCapacity = (value) => {
  if (typeof value === "boolean" || value === null || value === undefined || value === "") {
    throw createHttpError(400, "Capacity is required.");
  }
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > 1000000) {
    throw createHttpError(
      400,
      "Capacity must be a whole number between 1 and 1,000,000."
    );
  }
  return num;
};

const parsePosterUrl = (value) => {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string") {
    throw createHttpError(400, "Poster URL must be a valid web address.");
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.startsWith("/api/uploads/posters/")) {
    return trimmed;
  }
  if (trimmed.length > 2048) {
    throw createHttpError(400, "Poster URL must not exceed 2048 characters.");
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    throw createHttpError(400, "Poster URL must be a valid http or https URL.");
  }
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw createHttpError(400, "Poster URL must use http or https.");
  }
  return parsedUrl.href;
};

const validateSchedule = (startTime, endTime, registrationDeadline) => {
  if (endTime <= startTime) {
    throw createHttpError(400, "End date and time must be after start date and time.");
  }
  if (registrationDeadline && registrationDeadline > startTime) {
    throw createHttpError(
      400,
      "Registration deadline must be on or before the event start time."
    );
  }
};

const BASE_EVENT_SELECT = `
  SELECT
    e.id,
    e.organizer_id,
    u.full_name AS organizer_name,
    e.title,
    e.description,
    e.category,
    e.venue,
    e.location,
    e.poster_url,
    e.poster_storage_key,
    e.start_time,
    e.end_time,
    e.capacity,
    e.registration_deadline,
    e.status,
    e.created_at,
    e.updated_at,
    COALESCE(r.confirmed_count, 0) AS registered_count,
    COALESCE(r.waitlist_count, 0) AS waitlist_count,
    COALESCE(v.volunteer_count, 0) AS volunteer_count
  FROM events e
  JOIN users u ON u.id = e.organizer_id
  LEFT JOIN (
    SELECT
      event_id,
      COUNT(*) FILTER (WHERE status = 'CONFIRMED')::int AS confirmed_count,
      COUNT(*) FILTER (WHERE status = 'WAITLISTED')::int AS waitlist_count
    FROM registrations
    GROUP BY event_id
  ) r ON r.event_id = e.id
  LEFT JOIN (
    SELECT
      event_id,
      COUNT(*)::int AS volunteer_count
    FROM event_volunteers
    GROUP BY event_id
  ) v ON v.event_id = e.id
`;

const fetchRawEventById = async (db, eventId) => {
  const result = await db.query(`${BASE_EVENT_SELECT} WHERE e.id = $1`, [eventId]);
  if (result.rowCount === 0) {
    return null;
  }
  return result.rows[0];
};

const assertManagePermission = (eventRow, user) => {
  if (!user) {
    throw createHttpError(401, "Authentication is required.");
  }
  if (user.role === "ADMIN") {
    return;
  }
  if (user.role !== "ORGANIZER" || eventRow.organizer_id !== user.id) {
    throw createHttpError(403, "You can only manage your own events.");
  }
};

const getSortClause = (sortParam) => {
  if (typeof sortParam === "string" && SORT_CLAUSES[sortParam]) {
    return SORT_CLAUSES[sortParam];
  }
  return SORT_CLAUSES.date_asc;
};

const listEventsWithFilters = async ({
  search,
  category,
  location,
  dateFrom,
  dateTo,
  status,
  sort,
  organizerId,
  onlyPublished,
  page,
  limit,
}) => {
  const db = requirePool();
  const conditions = [];
  const params = [];

  if (onlyPublished) {
    params.push("PUBLISHED");
    conditions.push(`e.status = $${params.length}`);
  } else if (status) {
    const upperStatus = String(status).trim().toUpperCase();
    if (!VALID_STATUSES.has(upperStatus)) {
      throw createHttpError(400, "Invalid event status filter.");
    }
    params.push(upperStatus);
    conditions.push(`e.status = $${params.length}`);
  }

  if (organizerId) {
    params.push(organizerId);
    conditions.push(`e.organizer_id = $${params.length}`);
  }

  if (typeof category === "string") {
    const trimmedCategory = category.trim();
    if (trimmedCategory && trimmedCategory.toLowerCase() !== "all events") {
      params.push(trimmedCategory);
      conditions.push(`LOWER(e.category) = LOWER($${params.length})`);
    }
  }

  if (typeof location === "string" && location.trim()) {
    params.push(`%${location.trim()}%`);
    const idx = params.length;
    conditions.push(`(e.location ILIKE $${idx} OR e.venue ILIKE $${idx})`);
  }

  if (typeof dateFrom === "string" && dateFrom.trim()) {
    const parsedFrom = new Date(dateFrom.trim());
    if (Number.isNaN(parsedFrom.getTime())) {
      throw createHttpError(400, "Invalid dateFrom filter.");
    }
    params.push(parsedFrom.toISOString());
    conditions.push(`e.start_time >= $${params.length}`);
  }

  if (typeof dateTo === "string" && dateTo.trim()) {
    const rawTo = dateTo.trim();
    const parsedTo = new Date(rawTo.length === 10 ? `${rawTo}T23:59:59.999Z` : rawTo);
    if (Number.isNaN(parsedTo.getTime())) {
      throw createHttpError(400, "Invalid dateTo filter.");
    }
    params.push(parsedTo.toISOString());
    conditions.push(`e.start_time <= $${params.length}`);
  }

  if (typeof search === "string") {
    const trimmedSearch = search.trim();
    if (trimmedSearch) {
      params.push(`%${trimmedSearch}%`);
      const idx = params.length;
      conditions.push(
        `(e.title ILIKE $${idx} OR e.description ILIKE $${idx} OR e.venue ILIKE $${idx} OR e.location ILIKE $${idx})`
      );
    }
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const orderBy = getSortClause(sort);

  const countResult = await db.query(
    `SELECT COUNT(*)::int AS total FROM events e ${whereClause}`,
    params
  );
  const total = countResult.rows[0].total;

  const hasPagination = page !== undefined || limit !== undefined;
  let querySql = `${BASE_EVENT_SELECT} ${whereClause} ORDER BY ${orderBy}`;
  let queryParams = params;
  let resolvedPage = 1;
  let resolvedLimit = Math.max(total, 1);

  if (hasPagination) {
    resolvedPage = Math.max(1, Number.parseInt(String(page || "1"), 10) || 1);
    resolvedLimit = Math.min(
      50,
      Math.max(1, Number.parseInt(String(limit || "9"), 10) || 9)
    );
    const offset = (resolvedPage - 1) * resolvedLimit;
    queryParams = [...params, resolvedLimit, offset];
    querySql += ` LIMIT $${queryParams.length - 1} OFFSET $${queryParams.length}`;
  }

  const result = await db.query(querySql, queryParams);

  return {
    events: result.rows.map(toEventResponse),
    pagination: {
      page: resolvedPage,
      limit: resolvedLimit,
      total,
      totalPages: hasPagination ? Math.max(1, Math.ceil(total / resolvedLimit)) : 1,
    },
  };
};

const getPublishedEvents = async (query = {}) =>
  listEventsWithFilters({
    search: query.search,
    category: query.category,
    location: query.location,
    dateFrom: query.dateFrom,
    dateTo: query.dateTo,
    sort: query.sort,
    onlyPublished: true,
    page: query.page,
    limit: query.limit,
  });

const getRecommendedEvents = async (user = null) => {
  const db = requirePool();

  if (user) {
    const result = await db.query(
      `${BASE_EVENT_SELECT}
       WHERE e.status = 'PUBLISHED'
         AND e.start_time > NOW()
         AND e.id NOT IN (
           SELECT event_id FROM registrations WHERE participant_id = $1 AND status IN ('CONFIRMED', 'WAITLISTED')
         )
       ORDER BY
         CASE WHEN LOWER(e.category) IN (
           SELECT DISTINCT LOWER(ev.category)
           FROM registrations reg
           JOIN events ev ON ev.id = reg.event_id
           WHERE reg.participant_id = $1
         ) THEN 0 ELSE 1 END ASC,
         COALESCE(r.confirmed_count, 0) DESC,
         e.start_time ASC
       LIMIT 6`,
      [user.id]
    );
    return result.rows.map(toEventResponse);
  }

  const result = await db.query(
    `${BASE_EVENT_SELECT}
     WHERE e.status = 'PUBLISHED'
       AND e.start_time > NOW()
     ORDER BY COALESCE(r.confirmed_count, 0) DESC, e.start_time ASC
     LIMIT 6`
  );
  return result.rows.map(toEventResponse);
};

const getOrganizerEvents = async (user, query = {}) => {
  const viewAllAsAdmin = user.role === "ADMIN" && query.scope === "all";
  const result = await listEventsWithFilters({
    search: query.search,
    category: query.category,
    location: query.location,
    status: query.status,
    sort: query.sort || "newest",
    organizerId: viewAllAsAdmin ? null : user.id,
    onlyPublished: false,
  });
  return result.events;
};

const getEventById = async (eventId, user = null) => {
  const db = requirePool();
  assertValidUuid(eventId);
  const row = await fetchRawEventById(db, eventId);
  if (!row) {
    throw createHttpError(404, "Event not found.");
  }

  const isOwnerOrAdmin =
    Boolean(user) &&
    (user.role === "ADMIN" ||
      (user.role === "ORGANIZER" && row.organizer_id === user.id));

  if (row.status !== "PUBLISHED" && !isOwnerOrAdmin) {
    throw createHttpError(404, "Event not found.");
  }

  return toEventResponse(row);
};

const createEvent = async (input = {}, user) => {
  const db = requirePool();
  const title = parseRequiredText(input.title, "Title", 3, 200);
  const description = parseOptionalDescription(input.description);
  const category = parseRequiredText(input.category, "Category", 2, 80);
  const venue = parseRequiredText(input.venue, "Venue", 2, 255);
  const location = parseRequiredText(input.location, "Location", 2, 255);
  const startTime = parseValidTimestamp(input.startTime, "Start date and time");
  const endTime = parseValidTimestamp(input.endTime, "End date and time");
  const registrationDeadline = parseOptionalTimestamp(
    input.registrationDeadline,
    "Registration deadline"
  );
  const capacity = parseCapacity(input.capacity);
  const posterUrl = parsePosterUrl(input.posterUrl);
  const status =
    input.status === undefined || input.status === null || input.status === ""
      ? "DRAFT"
      : String(input.status).trim().toUpperCase();

  if (!CREATE_STATUSES.has(status)) {
    throw createHttpError(
      400,
      "New event status must be DRAFT or PUBLISHED."
    );
  }

  validateSchedule(startTime, endTime, registrationDeadline);

  const inserted = await db.query(
    `INSERT INTO events (
       organizer_id, title, description, category, venue, location,
       poster_url, start_time, end_time, capacity, registration_deadline, status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING id`,
    [
      user.id,
      title,
      description,
      category,
      venue,
      location,
      posterUrl,
      startTime.toISOString(),
      endTime.toISOString(),
      capacity,
      registrationDeadline ? registrationDeadline.toISOString() : null,
      status,
    ]
  );

  const eventId = inserted.rows[0].id;
  await recordAuditLog({
    actorId: user.id,
    action: "EVENT_CREATED",
    entityType: "EVENT",
    entityId: eventId,
    details: { title, status, capacity },
  });

  const row = await fetchRawEventById(db, eventId);
  return toEventResponse(row);
};

const notifyEventParticipants = async (db, eventId, { type, title, message, emailSubject }) => {
  try {
    const res = await db.query(
      `SELECT DISTINCT u.id, u.full_name, u.email
       FROM registrations r
       JOIN users u ON u.id = r.participant_id
       WHERE r.event_id = $1 AND r.status IN ('CONFIRMED', 'WAITLISTED')`,
      [eventId]
    );
    for (const row of res.rows) {
      await createNotification({
        userId: row.id,
        type,
        title,
        message,
        relatedEventId: eventId,
      });
      sendEmail({
        to: row.email,
        subject: emailSubject,
        heading: title,
        lines: [`Hello ${row.full_name},`, message],
      }).catch(() => {});
    }
  } catch {
    return;
  }
};

const updateEvent = async (eventId, input = {}, user) => {
  const db = requirePool();
  assertValidUuid(eventId);
  const existing = await fetchRawEventById(db, eventId);
  if (!existing) {
    throw createHttpError(404, "Event not found.");
  }

  assertManagePermission(existing, user);

  if (existing.status === "CANCELLED" || existing.status === "COMPLETED") {
    throw createHttpError(
      409,
      "Cancelled or completed events cannot be edited."
    );
  }

  const title =
    input.title !== undefined
      ? parseRequiredText(input.title, "Title", 3, 200)
      : existing.title;
  const description =
    input.description !== undefined
      ? parseOptionalDescription(input.description)
      : existing.description;
  const category =
    input.category !== undefined
      ? parseRequiredText(input.category, "Category", 2, 80)
      : existing.category;
  const venue =
    input.venue !== undefined
      ? parseRequiredText(input.venue, "Venue", 2, 255)
      : existing.venue;
  const location =
    input.location !== undefined
      ? parseRequiredText(input.location, "Location", 2, 255)
      : existing.location;
  const startTime =
    input.startTime !== undefined
      ? parseValidTimestamp(input.startTime, "Start date and time")
      : new Date(existing.start_time);
  const endTime =
    input.endTime !== undefined
      ? parseValidTimestamp(input.endTime, "End date and time")
      : new Date(existing.end_time);
  const registrationDeadline =
    input.registrationDeadline !== undefined
      ? parseOptionalTimestamp(
          input.registrationDeadline,
          "Registration deadline"
        )
      : existing.registration_deadline
        ? new Date(existing.registration_deadline)
        : null;
  const capacity =
    input.capacity !== undefined
      ? parseCapacity(input.capacity)
      : existing.capacity;
  const posterUrl =
    input.posterUrl !== undefined
      ? parsePosterUrl(input.posterUrl)
      : existing.poster_url;

  validateSchedule(startTime, endTime, registrationDeadline);

  const confirmedCount = Number(existing.registered_count || 0);
  if (capacity < confirmedCount) {
    throw createHttpError(
      409,
      `Capacity cannot be reduced below the ${confirmedCount} confirmed registrations.`
    );
  }

  const shouldClearStorageKey =
    input.posterUrl !== undefined &&
    posterUrl !== existing.poster_url &&
    existing.poster_storage_key;

  await db.query(
    `UPDATE events
     SET
       title = $1,
       description = $2,
       category = $3,
       venue = $4,
       location = $5,
       poster_url = $6,
       poster_storage_key = $7,
       start_time = $8,
       end_time = $9,
       capacity = $10,
       registration_deadline = $11
     WHERE id = $12`,
    [
      title,
      description,
      category,
      venue,
      location,
      posterUrl,
      shouldClearStorageKey ? null : existing.poster_storage_key,
      startTime.toISOString(),
      endTime.toISOString(),
      capacity,
      registrationDeadline ? registrationDeadline.toISOString() : null,
      eventId,
    ]
  );

  if (shouldClearStorageKey) {
    await deletePosterFile(existing.poster_storage_key);
  }

  await recordAuditLog({
    actorId: user.id,
    action: "EVENT_UPDATED",
    entityType: "EVENT",
    entityId: eventId,
    details: { title, capacity },
  });

  if (existing.status === "PUBLISHED") {
    notifyEventParticipants(db, eventId, {
      type: "EVENT_UPDATED",
      title: "Event Details Updated",
      message: `Details for "${title}" have been updated. Please check the event page for the latest schedule and venue.`,
      emailSubject: `Event Updated: ${title}`,
    }).catch(() => {});
  }

  const updated = await fetchRawEventById(db, eventId);
  return toEventResponse(updated);
};

const uploadEventPoster = async (eventId, file, user) => {
  const db = requirePool();
  assertValidUuid(eventId);
  const existing = await fetchRawEventById(db, eventId);
  if (!existing) {
    throw createHttpError(404, "Event not found.");
  }
  assertManagePermission(existing, user);

  const saved = await savePosterFile(file);
  try {
    await db.query(
      "UPDATE events SET poster_url = $1, poster_storage_key = $2 WHERE id = $3",
      [saved.posterUrl, saved.storageKey, eventId]
    );
  } catch (error) {
    await deletePosterFile(saved.storageKey);
    throw error;
  }

  if (existing.poster_storage_key) {
    await deletePosterFile(existing.poster_storage_key);
  }

  await recordAuditLog({
    actorId: user.id,
    action: "EVENT_POSTER_UPLOADED",
    entityType: "EVENT",
    entityId: eventId,
  });

  const updated = await fetchRawEventById(db, eventId);
  return toEventResponse(updated);
};

const removeEventPoster = async (eventId, user) => {
  const db = requirePool();
  assertValidUuid(eventId);
  const existing = await fetchRawEventById(db, eventId);
  if (!existing) {
    throw createHttpError(404, "Event not found.");
  }
  assertManagePermission(existing, user);

  await db.query(
    "UPDATE events SET poster_url = NULL, poster_storage_key = NULL WHERE id = $1",
    [eventId]
  );
  if (existing.poster_storage_key) {
    await deletePosterFile(existing.poster_storage_key);
  }

  await recordAuditLog({
    actorId: user.id,
    action: "EVENT_POSTER_REMOVED",
    entityType: "EVENT",
    entityId: eventId,
  });

  const updated = await fetchRawEventById(db, eventId);
  return toEventResponse(updated);
};

const changeEventStatus = async (eventId, targetStatus, user) => {
  const db = requirePool();
  assertValidUuid(eventId);
  const existing = await fetchRawEventById(db, eventId);
  if (!existing) {
    throw createHttpError(404, "Event not found.");
  }

  assertManagePermission(existing, user);

  if (existing.status === "COMPLETED") {
    throw createHttpError(409, "Completed events cannot be modified.");
  }

  if (targetStatus === "PUBLISHED") {
    if (existing.status === "CANCELLED") {
      throw createHttpError(409, "Cancelled events cannot be published.");
    }
    if (existing.status === "PUBLISHED") {
      return toEventResponse(existing);
    }
  }

  if (targetStatus === "DRAFT") {
    if (existing.status === "CANCELLED") {
      throw createHttpError(409, "Cancelled events cannot be unpublished.");
    }
    if (existing.status === "DRAFT") {
      return toEventResponse(existing);
    }
  }

  if (targetStatus === "CANCELLED" && existing.status === "CANCELLED") {
    return toEventResponse(existing);
  }

  if (targetStatus === "CANCELLED") {
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      await client.query("UPDATE events SET status = $1 WHERE id = $2", [
        targetStatus,
        eventId,
      ]);
      await client.query(
        `UPDATE passes p
         SET status = 'REVOKED', revoked_at = NOW()
         FROM registrations r
         WHERE p.registration_id = r.id
           AND r.event_id = $1
           AND p.status = 'ACTIVE'`,
        [eventId]
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    notifyEventParticipants(db, eventId, {
      type: "EVENT_CANCELLED",
      title: "Event Cancelled",
      message: `"${existing.title}" has been cancelled. Any active entry passes have been revoked.`,
      emailSubject: `Event Cancelled: ${existing.title}`,
    }).catch(() => {});
  } else {
    await db.query("UPDATE events SET status = $1 WHERE id = $2", [
      targetStatus,
      eventId,
    ]);
  }

  await recordAuditLog({
    actorId: user.id,
    action:
      targetStatus === "PUBLISHED"
        ? "EVENT_PUBLISHED"
        : targetStatus === "CANCELLED"
          ? "EVENT_CANCELLED"
          : "EVENT_UNPUBLISHED",
    entityType: "EVENT",
    entityId: eventId,
    details: { title: existing.title, previousStatus: existing.status },
  });

  const updated = await fetchRawEventById(db, eventId);
  return toEventResponse(updated);
};

const deleteEvent = async (eventId, user) => {
  const db = requirePool();
  assertValidUuid(eventId);
  const existing = await fetchRawEventById(db, eventId);
  if (!existing) {
    throw createHttpError(404, "Event not found.");
  }

  assertManagePermission(existing, user);

  if (existing.status === "PUBLISHED") {
    throw createHttpError(
      409,
      "Published events cannot be deleted. Unpublish or cancel the event first."
    );
  }

  const regCountResult = await db.query(
    "SELECT COUNT(*)::int AS cnt FROM registrations WHERE event_id = $1",
    [eventId]
  );
  if (regCountResult.rows[0].cnt > 0) {
    throw createHttpError(
      409,
      "Events with existing registrations cannot be deleted. Cancel the event instead."
    );
  }

  await db.query("DELETE FROM events WHERE id = $1", [eventId]);
  if (existing.poster_storage_key) {
    await deletePosterFile(existing.poster_storage_key);
  }

  await recordAuditLog({
    actorId: user.id,
    action: "EVENT_DELETED",
    entityType: "EVENT",
    entityId: eventId,
    details: { title: existing.title },
  });

  return { id: eventId, title: existing.title };
};

const escapeIcsText = (value) =>
  String(value || "")
    .replaceAll("\\", "\\\\")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,")
    .replace(/\r?\n/g, "\\n");

const formatIcsDate = (value) =>
  new Date(value)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");

const generateEventIcs = async (eventId, user = null) => {
  const event = await getEventById(eventId, user);
  const sequence = Math.floor(new Date(event.updatedAt).getTime() / 1000);
  const locationText = event.location
    ? `${event.venue}, ${event.location}`
    : event.venue;
  const icsStatus = event.status === "CANCELLED" ? "CANCELLED" : "CONFIRMED";

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//EventSphere//Event Platform//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.id}@eventsphere`,
    `SEQUENCE:${sequence}`,
    `DTSTAMP:${formatIcsDate(new Date())}`,
    `DTSTART:${formatIcsDate(event.startTime)}`,
    `DTEND:${formatIcsDate(event.endTime)}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    `DESCRIPTION:${escapeIcsText(event.description || `${event.category} event hosted by ${event.organizerName}`)}`,
    `LOCATION:${escapeIcsText(locationText)}`,
    `STATUS:${icsStatus}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  const slug =
    event.title
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "event";

  return {
    filename: `EventSphere-${slug}.ics`,
    content: `${lines.join("\r\n")}\r\n`,
  };
};

const getOrganizerAnalytics = async (user, scope = "mine") => {
  const db = requirePool();
  const viewAll = user.role === "ADMIN" && scope === "all";
  const filterClause = viewAll ? "" : "WHERE e.organizer_id = $1";
  const params = viewAll ? [] : [user.id];

  const [eventPerfRes, trendRes, categoryRes] = await Promise.all([
    db.query(
      `SELECT
         e.id,
         e.title,
         e.category,
         e.status,
         e.capacity,
         e.start_time,
         COUNT(r.id) FILTER (WHERE r.status = 'CONFIRMED')::int AS confirmed_count,
         COUNT(r.id) FILTER (WHERE r.status = 'WAITLISTED')::int AS waitlist_count,
         COUNT(r.id) FILTER (WHERE r.status = 'CANCELLED')::int AS cancelled_count,
         COUNT(a.id)::int AS checked_in_count
       FROM events e
       LEFT JOIN registrations r ON r.event_id = e.id
       LEFT JOIN attendance a ON a.registration_id = r.id
       ${filterClause}
       GROUP BY e.id
       ORDER BY e.start_time DESC
       LIMIT 20`,
      params
    ),
    db.query(
      `SELECT
         TO_CHAR(d.day, 'YYYY-MM-DD') AS date,
         COALESCE(r_cnt.cnt, 0)::int AS registrations,
         COALESCE(a_cnt.cnt, 0)::int AS check_ins
       FROM GENERATE_SERIES(
         CURRENT_DATE - INTERVAL '13 days',
         CURRENT_DATE,
         INTERVAL '1 day'
       ) AS d(day)
       LEFT JOIN (
         SELECT DATE(r.registered_at) AS day, COUNT(*)::int AS cnt
         FROM registrations r
         JOIN events e ON e.id = r.event_id
         ${filterClause}
         GROUP BY DATE(r.registered_at)
       ) r_cnt ON r_cnt.day = d.day
       LEFT JOIN (
         SELECT DATE(a.checked_in_at) AS day, COUNT(*)::int AS cnt
         FROM attendance a
         JOIN events e ON e.id = a.event_id
         ${filterClause}
         GROUP BY DATE(a.checked_in_at)
       ) a_cnt ON a_cnt.day = d.day
       ORDER BY d.day ASC`,
      params
    ),
    db.query(
      `SELECT e.category, COUNT(*)::int AS count
       FROM events e
       ${filterClause}
       GROUP BY e.category
       ORDER BY count DESC`,
      params
    ),
  ]);

  let totalCapacity = 0;
  let totalConfirmed = 0;
  let totalWaitlisted = 0;
  let totalCheckedIn = 0;

  const eventPerformance = eventPerfRes.rows.map((row) => {
    const cap = Number(row.capacity || 0);
    const confirmed = Number(row.confirmed_count || 0);
    const waitlisted = Number(row.waitlist_count || 0);
    const checkedIn = Number(row.checked_in_count || 0);
    totalCapacity += cap;
    totalConfirmed += confirmed;
    totalWaitlisted += waitlisted;
    totalCheckedIn += checkedIn;

    return {
      id: row.id,
      title: row.title,
      category: row.category,
      status: row.status,
      capacity: cap,
      confirmedCount: confirmed,
      waitlistCount: waitlisted,
      checkedInCount: checkedIn,
      utilizationRate: cap > 0 ? Math.round((confirmed / cap) * 1000) / 10 : 0,
      attendanceRate:
        confirmed > 0 ? Math.round((checkedIn / confirmed) * 1000) / 10 : 0,
    };
  });

  return {
    summary: {
      totalEvents: eventPerformance.length,
      totalCapacity,
      totalConfirmed,
      totalWaitlisted,
      totalCheckedIn,
      overallUtilization:
        totalCapacity > 0
          ? Math.round((totalConfirmed / totalCapacity) * 1000) / 10
          : 0,
      overallAttendanceRate:
        totalConfirmed > 0
          ? Math.round((totalCheckedIn / totalConfirmed) * 1000) / 10
          : 0,
    },
    trend: trendRes.rows,
    categoryDistribution: categoryRes.rows,
    eventPerformance,
  };
};

export {
  getPublishedEvents,
  getRecommendedEvents,
  getOrganizerEvents,
  getEventById,
  createEvent,
  updateEvent,
  uploadEventPoster,
  removeEventPoster,
  changeEventStatus,
  deleteEvent,
  generateEventIcs,
  getOrganizerAnalytics,
};
