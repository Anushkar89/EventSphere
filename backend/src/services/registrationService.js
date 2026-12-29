import { pool } from "../config/database.js";
import { createHttpError } from "../middleware/errorHandler.js";
import { recordAuditLog } from "./auditService.js";
import { sendEmail } from "./emailService.js";
import { createNotification } from "./notificationService.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_REGISTRATION_STATUSES = new Set([
  "CONFIRMED",
  "CANCELLED",
  "WAITLISTED",
]);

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

const BASE_REGISTRATION_SELECT = `
  SELECT
    r.id,
    r.event_id,
    r.participant_id,
    r.status,
    r.registered_at,
    r.updated_at,
    e.organizer_id AS event_organizer_id,
    e.title AS event_title,
    e.category AS event_category,
    e.venue AS event_venue,
    e.location AS event_location,
    e.poster_url AS event_poster_url,
    e.start_time AS event_start_time,
    e.end_time AS event_end_time,
    e.capacity AS event_capacity,
    e.registration_deadline AS event_registration_deadline,
    e.status AS event_status,
    u.full_name AS participant_name,
    u.email AS participant_email,
    p.id AS pass_id,
    p.pass_code AS pass_code,
    p.status AS pass_status,
    p.issued_at AS pass_issued_at,
    p.revoked_at AS pass_revoked_at,
    COALESCE(cnt.confirmed_count, 0) AS confirmed_count,
    COALESCE(wl.waitlist_position, NULL) AS waitlist_position,
    NOW() AS db_now
  FROM registrations r
  JOIN events e ON e.id = r.event_id
  JOIN users u ON u.id = r.participant_id
  LEFT JOIN passes p ON p.registration_id = r.id
  LEFT JOIN (
    SELECT event_id, COUNT(*)::int AS confirmed_count
    FROM registrations
    WHERE status = 'CONFIRMED'
    GROUP BY event_id
  ) cnt ON cnt.event_id = r.event_id
  LEFT JOIN (
    SELECT
      id,
      ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY registered_at ASC, id ASC)::int AS waitlist_position
    FROM registrations
    WHERE status = 'WAITLISTED'
  ) wl ON wl.id = r.id
`;

const canCancelRow = (row) => {
  if (row.status !== "CONFIRMED" && row.status !== "WAITLISTED") {
    return false;
  }
  if (row.event_status === "COMPLETED") {
    return false;
  }
  if (row.event_status === "CANCELLED") {
    return true;
  }
  const now = row.db_now ? new Date(row.db_now) : new Date();
  return new Date(row.event_start_time) > now;
};

const toRegistrationResponse = (row, includeParticipant = false) => {
  const registeredCount = Number(row.confirmed_count || 0);
  const availableSeats = Math.max(0, row.event_capacity - registeredCount);
  const payload = {
    id: row.id,
    eventId: row.event_id,
    participantId: row.participant_id,
    status: row.status,
    waitlistPosition:
      row.status === "WAITLISTED" && row.waitlist_position
        ? Number(row.waitlist_position)
        : null,
    registeredAt: row.registered_at,
    updatedAt: row.updated_at,
    canCancel: canCancelRow(row),
    event: {
      id: row.event_id,
      organizerId: row.event_organizer_id,
      title: row.event_title,
      category: row.event_category,
      venue: row.event_venue,
      location: row.event_location,
      posterUrl: row.event_poster_url || null,
      startTime: row.event_start_time,
      endTime: row.event_end_time,
      capacity: row.event_capacity,
      registeredCount,
      availableSeats,
      registrationDeadline: row.event_registration_deadline || null,
      status: row.event_status,
    },
    pass: row.pass_id
      ? {
          id: row.pass_id,
          passCode: row.pass_code,
          status: row.pass_status,
          issuedAt: row.pass_issued_at,
          revokedAt: row.pass_revoked_at || null,
        }
      : null,
  };

  if (includeParticipant) {
    payload.participant = {
      id: row.participant_id,
      fullName: row.participant_name,
      email: row.participant_email,
    };
  }

  return payload;
};

const fetchRawRegistrationById = async (db, registrationId) => {
  const result = await db.query(
    `${BASE_REGISTRATION_SELECT} WHERE r.id = $1`,
    [registrationId]
  );
  if (result.rowCount === 0) {
    return null;
  }
  return result.rows[0];
};

const assertEventNotClosedForRegistration = (eventRow) => {
  if (eventRow.status === "CANCELLED") {
    throw createHttpError(
      409,
      "This event has been cancelled and is no longer accepting registrations."
    );
  }
  if (eventRow.status === "COMPLETED") {
    throw createHttpError(
      409,
      "This event has already completed and is no longer accepting registrations."
    );
  }
  if (eventRow.status !== "PUBLISHED") {
    throw createHttpError(
      409,
      "Registrations are only accepted for published events."
    );
  }

  const now = new Date(eventRow.db_now);
  const startTime = new Date(eventRow.start_time);
  if (startTime <= now) {
    throw createHttpError(
      409,
      "Registration is closed because this event has already started."
    );
  }

  if (eventRow.registration_deadline) {
    const deadline = new Date(eventRow.registration_deadline);
    if (deadline < now) {
      throw createHttpError(
        409,
        "The registration deadline for this event has passed."
      );
    }
  }
};

const registerParticipant = async (input = {}, user) => {
  if (!user || user.role !== "PARTICIPANT") {
    throw createHttpError(
      403,
      "Only participant accounts can register for events."
    );
  }

  const eventId = input?.eventId;
  assertValidUuid(eventId, "event ID");

  const db = requirePool();
  const client = await db.connect();
  let newRegistrationId = null;

  try {
    await client.query("BEGIN");

    const eventResult = await client.query(
      `SELECT
         id,
         organizer_id,
         title,
         status,
         start_time,
         end_time,
         capacity,
         registration_deadline,
         NOW() AS db_now
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [eventId]
    );

    if (eventResult.rowCount === 0) {
      throw createHttpError(404, "Event not found.");
    }

    const eventRow = eventResult.rows[0];
    assertEventNotClosedForRegistration(eventRow);

    const existingResult = await client.query(
      `SELECT id, status
       FROM registrations
       WHERE event_id = $1 AND participant_id = $2`,
      [eventId, user.id]
    );

    if (existingResult.rowCount > 0) {
      const existingStatus = existingResult.rows[0].status;
      if (existingStatus === "CONFIRMED") {
        throw createHttpError(409, "You are already registered for this event.");
      }
      if (existingStatus === "CANCELLED") {
        throw createHttpError(
          409,
          "You have already cancelled your registration for this event."
        );
      }
      throw createHttpError(409, "A registration already exists for this event.");
    }

    const countResult = await client.query(
      `SELECT COUNT(*)::int AS confirmed_count
       FROM registrations
       WHERE event_id = $1 AND status = 'CONFIRMED'`,
      [eventId]
    );

    const confirmedCount = countResult.rows[0].confirmed_count;
    const targetStatus =
      confirmedCount >= eventRow.capacity ? "WAITLISTED" : "CONFIRMED";

    const insertResult = await client.query(
      `INSERT INTO registrations (event_id, participant_id, status)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [eventId, user.id, targetStatus]
    );

    newRegistrationId = insertResult.rows[0].id;
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    if (error?.code === "23505") {
      throw createHttpError(409, "You are already registered for this event.");
    }
    throw error;
  } finally {
    client.release();
  }

  const row = await fetchRawRegistrationById(db, newRegistrationId);
  const response = toRegistrationResponse(row, true);

  await createNotification({
    userId: user.id,
    type: response.status === "WAITLISTED" ? "WAITLIST" : "REGISTRATION",
    title:
      response.status === "WAITLISTED"
        ? "Added to Event Waitlist"
        : "Registration Confirmed",
    message:
      response.status === "WAITLISTED"
        ? `"${response.event.title}" is currently full. You are #${response.waitlistPosition} on the waitlist and will be promoted automatically if a seat opens.`
        : `Your seat for "${response.event.title}" is confirmed. Open your dashboard to view your QR pass.`,
    relatedEventId: response.eventId,
  });

  sendEmail({
    to: user.email,
    subject:
      response.status === "WAITLISTED"
        ? `Waitlisted: ${response.event.title}`
        : `Registration Confirmed: ${response.event.title}`,
    heading:
      response.status === "WAITLISTED"
        ? "You are on the waitlist"
        : "Your registration is confirmed",
    lines:
      response.status === "WAITLISTED"
        ? [
            `Hello ${user.fullName},`,
            `You are currently #${response.waitlistPosition} on the waitlist for ${response.event.title}.`,
            "We will notify you immediately if a seat opens up.",
          ]
        : [
            `Hello ${user.fullName},`,
            `Your registration for ${response.event.title} is confirmed.`,
            `Registration ID: ${response.id}`,
            "Sign in to EventSphere to view your QR entry pass and download your PDF ticket.",
          ],
  }).catch(() => {});

  return response;
};

const getParticipantRegistrations = async (user, query = {}) => {
  const db = requirePool();
  const statusFilter =
    typeof query.status === "string" && query.status.trim()
      ? query.status.trim().toUpperCase()
      : "";

  if (statusFilter && !VALID_REGISTRATION_STATUSES.has(statusFilter)) {
    throw createHttpError(400, "Invalid registration status filter.");
  }

  const allResult = await db.query(
    `${BASE_REGISTRATION_SELECT}
     WHERE r.participant_id = $1
     ORDER BY r.registered_at DESC`,
    [user.id]
  );

  const summary = {
    total: allResult.rows.length,
    upcoming: 0,
    completed: 0,
    cancelled: 0,
  };

  for (const row of allResult.rows) {
    const now = new Date(row.db_now);
    const endTime = new Date(row.event_end_time);

    if (row.status === "CANCELLED") {
      summary.cancelled += 1;
    } else if (row.status === "CONFIRMED") {
      if (row.event_status === "COMPLETED" || (row.event_status !== "CANCELLED" && endTime <= now)) {
        summary.completed += 1;
      } else if (row.event_status !== "CANCELLED") {
        summary.upcoming += 1;
      }
    }
  }

  const filteredRows = statusFilter
    ? allResult.rows.filter((row) => row.status === statusFilter)
    : allResult.rows;

  return {
    summary,
    registrations: filteredRows.map((row) => toRegistrationResponse(row, false)),
  };
};

const getRegistrationById = async (registrationId, user) => {
  const db = requirePool();
  assertValidUuid(registrationId, "registration ID");

  const row = await fetchRawRegistrationById(db, registrationId);
  if (!row) {
    throw createHttpError(404, "Registration not found.");
  }

  const isParticipantOwner =
    user.role === "PARTICIPANT" && row.participant_id === user.id;
  const isOrganizerOwner =
    user.role === "ORGANIZER" && row.event_organizer_id === user.id;
  const isAdmin = user.role === "ADMIN";

  if (!isParticipantOwner && !isOrganizerOwner && !isAdmin) {
    throw createHttpError(
      403,
      "You do not have permission to view this registration."
    );
  }

  return toRegistrationResponse(row, isOrganizerOwner || isAdmin || isParticipantOwner);
};

const cancelRegistration = async (registrationId, user) => {
  assertValidUuid(registrationId, "registration ID");
  const db = requirePool();
  const client = await db.connect();
  let promoted = null;
  let cancelledEventTitle = "";
  let cancelledWasConfirmed = false;
  let cancelledOwnerId = null;

  try {
    await client.query("BEGIN");

    const lookupResult = await client.query(
      "SELECT id, event_id, participant_id FROM registrations WHERE id = $1",
      [registrationId]
    );

    if (lookupResult.rowCount === 0) {
      throw createHttpError(404, "Registration not found.");
    }

    const lookup = lookupResult.rows[0];
    cancelledOwnerId = lookup.participant_id;
    const isOwner = user.role === "PARTICIPANT" && lookup.participant_id === user.id;
    const isAdmin = user.role === "ADMIN";

    if (!isOwner && !isAdmin) {
      throw createHttpError(
        403,
        "You do not have permission to cancel this registration."
      );
    }

    const eventResult = await client.query(
      `SELECT id, title, status, start_time, end_time, capacity, NOW() AS db_now
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [lookup.event_id]
    );

    if (eventResult.rowCount === 0) {
      throw createHttpError(404, "Event not found.");
    }

    const regResult = await client.query(
      `SELECT id, status
       FROM registrations
       WHERE id = $1
       FOR UPDATE`,
      [registrationId]
    );

    if (regResult.rowCount === 0) {
      throw createHttpError(404, "Registration not found.");
    }

    const eventRow = eventResult.rows[0];
    const regRow = regResult.rows[0];
    cancelledEventTitle = eventRow.title;
    cancelledWasConfirmed = regRow.status === "CONFIRMED";

    if (regRow.status === "CANCELLED") {
      throw createHttpError(409, "This registration is already cancelled.");
    }

    if (eventRow.status === "COMPLETED") {
      throw createHttpError(
        409,
        "Registrations cannot be cancelled for completed events."
      );
    }

    if (
      eventRow.status !== "CANCELLED" &&
      new Date(eventRow.start_time) <= new Date(eventRow.db_now)
    ) {
      throw createHttpError(
        409,
        "Registrations cannot be cancelled after the event has started."
      );
    }

    await client.query(
      "UPDATE registrations SET status = 'CANCELLED' WHERE id = $1",
      [registrationId]
    );

    await client.query(
      `UPDATE passes
       SET status = 'REVOKED', revoked_at = NOW()
       WHERE registration_id = $1 AND status = 'ACTIVE'`,
      [registrationId]
    );

    if (
      cancelledWasConfirmed &&
      eventRow.status === "PUBLISHED" &&
      new Date(eventRow.start_time) > new Date(eventRow.db_now)
    ) {
      const confirmedRes = await client.query(
        `SELECT COUNT(*)::int AS cnt
         FROM registrations
         WHERE event_id = $1 AND status = 'CONFIRMED'`,
        [eventRow.id]
      );
      if (confirmedRes.rows[0].cnt < eventRow.capacity) {
        const nextWaitlisted = await client.query(
          `SELECT r.id, r.participant_id, u.full_name, u.email
           FROM registrations r
           JOIN users u ON u.id = r.participant_id
           WHERE r.event_id = $1 AND r.status = 'WAITLISTED'
           ORDER BY r.registered_at ASC, r.id ASC
           LIMIT 1
           FOR UPDATE OF r`,
          [eventRow.id]
        );
        if (nextWaitlisted.rowCount > 0) {
          promoted = nextWaitlisted.rows[0];
          await client.query(
            "UPDATE registrations SET status = 'CONFIRMED' WHERE id = $1",
            [promoted.id]
          );
        }
      }
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  const updated = await fetchRawRegistrationById(db, registrationId);

  await createNotification({
    userId: cancelledOwnerId,
    type: "REGISTRATION_CANCELLED",
    title: "Registration Cancelled",
    message: `Your registration for "${cancelledEventTitle}" has been cancelled.`,
    relatedEventId: updated.event_id,
  });

  if (promoted) {
    await recordAuditLog({
      actorId: user.id,
      action: "WAITLIST_PROMOTED",
      entityType: "REGISTRATION",
      entityId: promoted.id,
      details: { eventId: updated.event_id, participantId: promoted.participant_id },
    });
    await createNotification({
      userId: promoted.participant_id,
      type: "WAITLIST_PROMOTED",
      title: "Seat Confirmed from Waitlist",
      message: `A seat opened up for "${cancelledEventTitle}". Your registration is now CONFIRMED and you can generate your QR pass.`,
      relatedEventId: updated.event_id,
    });
    sendEmail({
      to: promoted.email,
      subject: `Seat Confirmed: ${cancelledEventTitle}`,
      heading: "You have been promoted from the waitlist",
      lines: [
        `Hello ${promoted.full_name},`,
        `Great news! A seat opened up for ${cancelledEventTitle} and your registration is now confirmed.`,
        "Sign in to EventSphere to generate your QR entry pass.",
      ],
    }).catch(() => {});
  }

  return toRegistrationResponse(updated, false);
};

const getEventRegistrations = async (eventId, user, query = {}) => {
  const db = requirePool();
  assertValidUuid(eventId, "event ID");

  const statusFilter =
    typeof query.status === "string" && query.status.trim()
      ? query.status.trim().toUpperCase()
      : "";

  if (statusFilter && !VALID_REGISTRATION_STATUSES.has(statusFilter)) {
    throw createHttpError(400, "Invalid registration status filter.");
  }

  const eventResult = await db.query(
    `SELECT
       id,
       organizer_id,
       title,
       category,
       venue,
       location,
       start_time,
       end_time,
       capacity,
       registration_deadline,
       status
     FROM events
     WHERE id = $1`,
    [eventId]
  );

  if (eventResult.rowCount === 0) {
    throw createHttpError(404, "Event not found.");
  }

  const eventRow = eventResult.rows[0];
  const isOwner = user.role === "ORGANIZER" && eventRow.organizer_id === user.id;
  const isAdmin = user.role === "ADMIN";

  if (!isOwner && !isAdmin) {
    throw createHttpError(
      403,
      "You can only view registrations for your own events."
    );
  }

  const regResult = await db.query(
    `SELECT
       r.id,
       r.event_id,
       r.participant_id,
       r.status,
       r.registered_at,
       r.updated_at,
       u.full_name AS participant_name,
       u.email AS participant_email
     FROM registrations r
     JOIN users u ON u.id = r.participant_id
     WHERE r.event_id = $1
     ORDER BY r.registered_at DESC`,
    [eventId]
  );

  const summary = {
    total: regResult.rows.length,
    confirmed: 0,
    cancelled: 0,
    waitlisted: 0,
  };

  for (const row of regResult.rows) {
    if (row.status === "CONFIRMED") {
      summary.confirmed += 1;
    } else if (row.status === "CANCELLED") {
      summary.cancelled += 1;
    } else if (row.status === "WAITLISTED") {
      summary.waitlisted += 1;
    }
  }

  const filtered = statusFilter
    ? regResult.rows.filter((row) => row.status === statusFilter)
    : regResult.rows;

  return {
    event: {
      id: eventRow.id,
      title: eventRow.title,
      category: eventRow.category,
      venue: eventRow.venue,
      location: eventRow.location,
      startTime: eventRow.start_time,
      endTime: eventRow.end_time,
      capacity: eventRow.capacity,
      registeredCount: summary.confirmed,
      availableSeats: Math.max(0, eventRow.capacity - summary.confirmed),
      registrationDeadline: eventRow.registration_deadline || null,
      status: eventRow.status,
    },
    summary,
    registrations: filtered.map((row) => ({
      id: row.id,
      eventId: row.event_id,
      status: row.status,
      registeredAt: row.registered_at,
      updatedAt: row.updated_at,
      participant: {
        id: row.participant_id,
        fullName: row.participant_name,
        email: row.participant_email,
      },
    })),
  };
};

export {
  registerParticipant,
  getParticipantRegistrations,
  getRegistrationById,
  cancelRegistration,
  getEventRegistrations,
};
