import bcrypt from "bcrypt";
import crypto from "node:crypto";
import PDFDocument from "pdfkit";
import { pool } from "../config/database.js";
import env from "../config/env.js";
import { createHttpError } from "../middleware/errorHandler.js";
import { hashToken, safeHexEqual } from "./passService.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_FORMAT_REGEX = /^[A-Za-z0-9_-]{32,128}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ATTENDANCE_FILTERS = new Set(["CHECKED_IN", "PENDING", "CANCELLED"]);
const ATTENDANCE_SORTS = {
  name_asc: "LOWER(u.full_name) ASC, r.registered_at ASC",
  name_desc: "LOWER(u.full_name) DESC, r.registered_at ASC",
  checked_in_desc: "a.checked_in_at DESC NULLS LAST, r.registered_at DESC",
  registered_desc: "r.registered_at DESC",
  registered_asc: "r.registered_at ASC",
};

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

const isVolunteerAssignedToEvent = async (db, eventId, volunteerId) => {
  const result = await db.query(
    `SELECT id
     FROM event_volunteers
     WHERE event_id = $1 AND volunteer_id = $2`,
    [eventId, volunteerId]
  );
  return result.rowCount > 0;
};

const assertEventCheckInPermission = async (db, eventRow, user) => {
  if (!user) {
    throw createHttpError(401, "Authentication is required.");
  }
  if (user.role === "ADMIN") {
    return;
  }
  if (user.role === "ORGANIZER") {
    if (eventRow.organizer_id !== user.id) {
      throw createHttpError(
        403,
        "You can only manage attendance for your own events."
      );
    }
    return;
  }
  if (user.role === "VOLUNTEER") {
    const assigned = await isVolunteerAssignedToEvent(db, eventRow.id, user.id);
    if (!assigned) {
      throw createHttpError(
        403,
        "You are not assigned as a check-in volunteer for this event."
      );
    }
    return;
  }
  throw createHttpError(
    403,
    "Participants cannot verify or mark attendance."
  );
};

const assertEventManagePermission = (eventRow, user) => {
  if (!user) {
    throw createHttpError(401, "Authentication is required.");
  }
  if (user.role === "ADMIN") {
    return;
  }
  if (user.role === "ORGANIZER" && eventRow.organizer_id === user.id) {
    return;
  }
  throw createHttpError(
    403,
    "You do not have permission to manage this event."
  );
};

const fetchEventCore = async (db, eventId) => {
  const result = await db.query(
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
       status
     FROM events
     WHERE id = $1`,
    [eventId]
  );
  return result.rowCount > 0 ? result.rows[0] : null;
};

const getAssignedEventsForVolunteer = async (user) => {
  const db = requirePool();
  const result = await db.query(
    `SELECT
       e.id,
       e.title,
       e.category,
       e.venue,
       e.location,
       e.poster_url,
       e.start_time,
       e.end_time,
       e.capacity,
       e.status,
       ev.assigned_at,
       COALESCE(r_stats.confirmed_count, 0)::int AS confirmed_count,
       COALESCE(a_stats.checked_in_count, 0)::int AS checked_in_count
     FROM event_volunteers ev
     JOIN events e ON e.id = ev.event_id
     LEFT JOIN (
       SELECT event_id, COUNT(*)::int AS confirmed_count
       FROM registrations
       WHERE status = 'CONFIRMED'
       GROUP BY event_id
     ) r_stats ON r_stats.event_id = e.id
     LEFT JOIN (
       SELECT event_id, COUNT(*)::int AS checked_in_count
       FROM attendance
       GROUP BY event_id
     ) a_stats ON a_stats.event_id = e.id
     WHERE ev.volunteer_id = $1
     ORDER BY e.start_time ASC, ev.assigned_at DESC`,
    [user.id]
  );

  return result.rows.map((row) => {
    const confirmedCount = Number(row.confirmed_count || 0);
    const checkedInCount = Number(row.checked_in_count || 0);
    const attendancePercentage =
      confirmedCount > 0
        ? Math.round((checkedInCount / confirmedCount) * 1000) / 10
        : 0;
    return {
      id: row.id,
      title: row.title,
      category: row.category,
      venue: row.venue,
      location: row.location,
      posterUrl: row.poster_url || null,
      startTime: row.start_time,
      endTime: row.end_time,
      capacity: row.capacity,
      status: row.status,
      assignedAt: row.assigned_at,
      confirmedCount,
      checkedInCount,
      notCheckedInCount: Math.max(0, confirmedCount - checkedInCount),
      attendancePercentage,
    };
  });
};

const listEventVolunteers = async (eventId, user) => {
  const db = requirePool();
  assertValidUuid(eventId, "event ID");

  const eventRow = await fetchEventCore(db, eventId);
  if (!eventRow) {
    throw createHttpError(404, "Event not found.");
  }
  assertEventManagePermission(eventRow, user);

  const result = await db.query(
    `SELECT
       ev.id,
       ev.event_id,
       ev.volunteer_id,
       ev.assigned_at,
       u.full_name,
       u.email,
       u.is_active,
       ab.full_name AS assigned_by_name
     FROM event_volunteers ev
     JOIN users u ON u.id = ev.volunteer_id
     JOIN users ab ON ab.id = ev.assigned_by
     WHERE ev.event_id = $1
     ORDER BY ev.assigned_at DESC`,
    [eventId]
  );

  return result.rows.map((row) => ({
    id: row.id,
    eventId: row.event_id,
    volunteerId: row.volunteer_id,
    fullName: row.full_name,
    email: row.email,
    isActive: row.is_active,
    assignedAt: row.assigned_at,
    assignedByName: row.assigned_by_name,
  }));
};

const getSaltRounds = () => {
  const parsed = env.bcryptSaltRounds;
  if (Number.isInteger(parsed) && parsed >= 10 && parsed <= 14) {
    return parsed;
  }
  return 12;
};

const listAvailableVolunteersForEvent = async (eventId, query = {}, user) => {
  const db = requirePool();
  assertValidUuid(eventId, "event ID");

  const eventRow = await fetchEventCore(db, eventId);
  if (!eventRow) {
    throw createHttpError(404, "Event not found.");
  }
  assertEventManagePermission(eventRow, user);

  const search = typeof query?.search === "string" ? query.search.trim() : "";
  const rawLimit = Number.parseInt(String(query?.limit || "50"), 10);
  const limit = Number.isInteger(rawLimit)
    ? Math.min(Math.max(rawLimit, 1), 100)
    : 50;

  const params = [eventId];
  const conditions = [
    "u.role = 'VOLUNTEER'",
    "u.is_active = TRUE",
    `NOT EXISTS (
       SELECT 1
       FROM event_volunteers ev
       WHERE ev.event_id = $1 AND ev.volunteer_id = u.id
     )`,
  ];

  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(`(u.full_name ILIKE $${idx} OR u.email ILIKE $${idx})`);
  }

  params.push(limit);
  const result = await db.query(
    `SELECT u.id, u.full_name, u.email, u.created_at
     FROM users u
     WHERE ${conditions.join(" AND ")}
     ORDER BY LOWER(u.full_name) ASC, LOWER(u.email) ASC
     LIMIT $${params.length}`,
    params
  );

  return result.rows.map((row) => ({
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    createdAt: row.created_at,
  }));
};

const assignVolunteerToEvent = async (eventId, input = {}, user) => {
  const db = requirePool();
  assertValidUuid(eventId, "event ID");

  const eventRow = await fetchEventCore(db, eventId);
  if (!eventRow) {
    throw createHttpError(404, "Event not found.");
  }
  assertEventManagePermission(eventRow, user);

  const rawVolunteerId =
    typeof input?.volunteerId === "string" ? input.volunteerId.trim() : "";
  const rawEmail =
    typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
  const rawFullName =
    typeof input?.fullName === "string" ? input.fullName.trim() : "";
  const rawPassword =
    typeof input?.password === "string" ? input.password : "";

  if (!rawVolunteerId && (!rawEmail || !EMAIL_REGEX.test(rawEmail))) {
    throw createHttpError(
      400,
      "Please select a registered volunteer or provide a valid email address."
    );
  }
  if (rawEmail && rawEmail.length > 255) {
    throw createHttpError(400, "Email address must not exceed 255 characters.");
  }
  if (rawVolunteerId) {
    assertValidUuid(rawVolunteerId, "volunteer ID");
  }

  const client = await db.connect();
  try {
    await client.query("BEGIN");

    let volUser = null;
    let accountCreated = false;
    let requiresPasswordSetup = false;

    if (rawVolunteerId) {
      const volResult = await client.query(
        `SELECT id, full_name, email, role, is_active
         FROM users
         WHERE id = $1`,
        [rawVolunteerId]
      );
      if (volResult.rowCount === 0) {
        throw createHttpError(404, "Selected volunteer account was not found.");
      }
      volUser = volResult.rows[0];
    } else {
      const volResult = await client.query(
        `SELECT id, full_name, email, role, is_active
         FROM users
         WHERE LOWER(email) = $1`,
        [rawEmail]
      );

      if (volResult.rowCount > 0) {
        volUser = volResult.rows[0];
      } else {
        if (!rawFullName) {
          throw createHttpError(
            404,
            "No EventSphere account was found with that email address. Enter the volunteer's full name to create and assign their account."
          );
        }
        if (rawFullName.length < 2) {
          throw createHttpError(
            400,
            "Volunteer full name must be at least 2 characters."
          );
        }
        if (rawFullName.length > 120) {
          throw createHttpError(
            400,
            "Volunteer full name must not exceed 120 characters."
          );
        }

        let passwordToHash;
        if (rawPassword) {
          if (rawPassword.length < 8) {
            throw createHttpError(
              400,
              "Initial password must be at least 8 characters."
            );
          }
          if (Buffer.byteLength(rawPassword, "utf8") > 72) {
            throw createHttpError(
              400,
              "Initial password must not exceed 72 bytes."
            );
          }
          passwordToHash = rawPassword;
        } else {
          passwordToHash = crypto.randomBytes(32).toString("base64url");
          requiresPasswordSetup = true;
        }

        const passwordHash = await bcrypt.hash(passwordToHash, getSaltRounds());
        const createdUserRes = await client.query(
          `INSERT INTO users (full_name, email, password_hash, role, is_active)
           VALUES ($1, $2, $3, 'VOLUNTEER', TRUE)
           RETURNING id, full_name, email, role, is_active`,
          [rawFullName, rawEmail, passwordHash]
        );
        volUser = createdUserRes.rows[0];
        accountCreated = true;
      }
    }

    if (volUser.role !== "VOLUNTEER") {
      throw createHttpError(
        400,
        `Only accounts with the VOLUNTEER role can be assigned to check-in. This account has role ${volUser.role}.`
      );
    }

    if (!volUser.is_active) {
      throw createHttpError(409, "This volunteer account is deactivated.");
    }

    const inserted = await client.query(
      `INSERT INTO event_volunteers (event_id, volunteer_id, assigned_by)
       VALUES ($1, $2, $3)
       RETURNING id, event_id, volunteer_id, assigned_at`,
      [eventId, volUser.id, user.id]
    );

    await client.query("COMMIT");

    const row = inserted.rows[0];
    return {
      id: row.id,
      eventId: row.event_id,
      eventTitle: eventRow.title,
      volunteerId: row.volunteer_id,
      fullName: volUser.full_name,
      email: volUser.email,
      isActive: volUser.is_active,
      assignedAt: row.assigned_at,
      assignedByName: user.fullName,
      accountCreated,
      requiresPasswordSetup,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    if (error?.code === "23505") {
      throw createHttpError(
        409,
        "This volunteer is already assigned to this event."
      );
    }
    throw error;
  } finally {
    client.release();
  }
};

const removeVolunteerFromEvent = async (eventId, volunteerId, user) => {
  const db = requirePool();
  assertValidUuid(eventId, "event ID");
  assertValidUuid(volunteerId, "volunteer ID");

  const eventRow = await fetchEventCore(db, eventId);
  if (!eventRow) {
    throw createHttpError(404, "Event not found.");
  }
  assertEventManagePermission(eventRow, user);

  const deleted = await db.query(
    `DELETE FROM event_volunteers
     WHERE event_id = $1 AND volunteer_id = $2
     RETURNING id`,
    [eventId, volunteerId]
  );

  if (deleted.rowCount === 0) {
    throw createHttpError(404, "Volunteer assignment not found.");
  }

  return { eventId, eventTitle: eventRow.title, volunteerId };
};

const buildCheckInErrorPayload = (code, message, extra = {}) => ({
  checkedIn: false,
  reason: code,
  message,
  ...extra,
});

const performLockedCheckIn = async ({
  client,
  lockedEvent,
  lockedRegistration,
  lockedPass,
  participantName,
  user,
  method,
}) => {
  if (lockedEvent.status === "CANCELLED") {
    return {
      httpStatus: 409,
      body: buildCheckInErrorPayload(
        "EVENT_CANCELLED",
        "This event has been cancelled. Check-in is closed."
      ),
    };
  }

  if (lockedEvent.status === "COMPLETED") {
    return {
      httpStatus: 409,
      body: buildCheckInErrorPayload(
        "EVENT_COMPLETED",
        "This event has already completed. Check-in is closed."
      ),
    };
  }

  if (lockedEvent.status !== "PUBLISHED") {
    return {
      httpStatus: 409,
      body: buildCheckInErrorPayload(
        "EVENT_NOT_PUBLISHED",
        "Check-in is only allowed for published events."
      ),
    };
  }

  if (lockedRegistration.status === "CANCELLED") {
    return {
      httpStatus: 409,
      body: buildCheckInErrorPayload(
        "REGISTRATION_CANCELLED",
        "This registration has been cancelled.",
        { registrationId: lockedRegistration.id }
      ),
    };
  }

  if (lockedRegistration.status !== "CONFIRMED") {
    return {
      httpStatus: 409,
      body: buildCheckInErrorPayload(
        "REGISTRATION_NOT_CONFIRMED",
        "Only confirmed registrations can be checked in.",
        { registrationId: lockedRegistration.id }
      ),
    };
  }

  if (!lockedPass) {
    return {
      httpStatus: 409,
      body: buildCheckInErrorPayload(
        "PASS_NOT_ISSUED",
        "No active QR entry pass exists for this registration yet. Ask the participant to open their QR pass first.",
        { registrationId: lockedRegistration.id }
      ),
    };
  }

  if (lockedPass.status === "REVOKED") {
    return {
      httpStatus: 409,
      body: buildCheckInErrorPayload(
        "PASS_REVOKED",
        "This entry pass has been revoked and cannot be used.",
        {
          registrationId: lockedRegistration.id,
          passCode: lockedPass.pass_code,
          participantName,
          eventTitle: lockedEvent.title,
        }
      ),
    };
  }

  const existingAttendance = await client.query(
    `SELECT id, checked_in_at, check_in_method
     FROM attendance
     WHERE registration_id = $1 OR pass_id = $2`,
    [lockedRegistration.id, lockedPass.id]
  );

  if (existingAttendance.rowCount > 0 || lockedPass.status === "USED") {
    const prev = existingAttendance.rows[0] || null;
    return {
      httpStatus: 409,
      body: buildCheckInErrorPayload(
        "ALREADY_CHECKED_IN",
        "This participant has already been checked in.",
        {
          attendance: {
            registrationId: lockedRegistration.id,
            passCode: lockedPass.pass_code,
            participantName,
            eventId: lockedEvent.id,
            eventTitle: lockedEvent.title,
            checkedInAt: prev ? prev.checked_in_at : null,
            checkInMethod: prev ? prev.check_in_method : null,
          },
        }
      ),
    };
  }

  if (lockedPass.status !== "ACTIVE") {
    return {
      httpStatus: 409,
      body: buildCheckInErrorPayload(
        "PASS_NOT_ACTIVE",
        "This entry pass is not active for check-in."
      ),
    };
  }

  await client.query(
    "UPDATE passes SET status = 'USED' WHERE id = $1",
    [lockedPass.id]
  );

  const inserted = await client.query(
    `INSERT INTO attendance (
       event_id,
       pass_id,
       registration_id,
       verified_by,
       check_in_method
     )
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, checked_in_at, check_in_method`,
    [lockedEvent.id, lockedPass.id, lockedRegistration.id, user.id, method]
  );

  const att = inserted.rows[0];
  return {
    httpStatus: 200,
    body: {
      checkedIn: true,
      message: "Check-in successful.",
      attendance: {
        id: att.id,
        eventId: lockedEvent.id,
        eventTitle: lockedEvent.title,
        registrationId: lockedRegistration.id,
        passCode: lockedPass.pass_code,
        participantName,
        checkedInAt: att.checked_in_at,
        checkInMethod: att.check_in_method,
        verifiedByName: user.fullName,
      },
    },
  };
};

const checkInByQrToken = async (input = {}, user) => {
  const rawToken = typeof input?.token === "string" ? input.token.trim() : "";
  if (!rawToken || !TOKEN_FORMAT_REGEX.test(rawToken)) {
    return {
      httpStatus: 400,
      body: buildCheckInErrorPayload(
        "INVALID_TOKEN",
        "Invalid QR pass token format."
      ),
    };
  }

  const eventId = input?.eventId;
  assertValidUuid(eventId, "event ID");

  const db = requirePool();
  const computedHash = hashToken(rawToken);
  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const eventResult = await client.query(
      `SELECT id, organizer_id, title, status
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [eventId]
    );

    if (eventResult.rowCount === 0) {
      await client.query("ROLLBACK");
      throw createHttpError(404, "Event not found.");
    }

    const lockedEvent = eventResult.rows[0];
    await assertEventCheckInPermission(client, lockedEvent, user);

    const passLookup = await client.query(
      `SELECT
         p.id,
         p.registration_id,
         p.pass_code,
         p.qr_token,
         p.status,
         r.event_id,
         r.participant_id
       FROM passes p
       JOIN registrations r ON r.id = p.registration_id
       WHERE p.qr_token = $1
       FOR UPDATE OF p, r`,
      [computedHash]
    );

    if (passLookup.rowCount === 0) {
      await client.query("ROLLBACK");
      return {
        httpStatus: 404,
        body: buildCheckInErrorPayload(
          "INVALID_TOKEN",
          "Invalid or unrecognized QR pass."
        ),
      };
    }

    const passRow = passLookup.rows[0];
    if (!safeHexEqual(passRow.qr_token, computedHash)) {
      await client.query("ROLLBACK");
      return {
        httpStatus: 404,
        body: buildCheckInErrorPayload(
          "INVALID_TOKEN",
          "Invalid or unrecognized QR pass."
        ),
      };
    }

    if (passRow.event_id !== eventId) {
      await client.query("ROLLBACK");
      return {
        httpStatus: 409,
        body: buildCheckInErrorPayload(
          "WRONG_EVENT",
          "This QR pass belongs to a different event."
        ),
      };
    }

    const regResult = await client.query(
      `SELECT r.id, r.status, u.full_name AS participant_name
       FROM registrations r
       JOIN users u ON u.id = r.participant_id
       WHERE r.id = $1`,
      [passRow.registration_id]
    );

    const regRow = regResult.rows[0];
    const outcome = await performLockedCheckIn({
      client,
      lockedEvent,
      lockedRegistration: regRow,
      lockedPass: passRow,
      participantName: regRow.participant_name,
      user,
      method: "QR_SCAN",
    });

    if (outcome.httpStatus === 200) {
      await client.query("COMMIT");
    } else {
      await client.query("ROLLBACK");
    }

    return outcome;
  } catch (error) {
    await client.query("ROLLBACK");
    if (error?.code === "23505") {
      return {
        httpStatus: 409,
        body: buildCheckInErrorPayload(
          "ALREADY_CHECKED_IN",
          "This participant has already been checked in."
        ),
      };
    }
    throw error;
  } finally {
    client.release();
  }
};

const checkInByManualRegistration = async (input = {}, user) => {
  const eventId = input?.eventId;
  const registrationId =
    typeof input?.registrationId === "string"
      ? input.registrationId.trim()
      : "";

  assertValidUuid(eventId, "event ID");
  assertValidUuid(registrationId, "registration ID");

  const db = requirePool();
  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const eventResult = await client.query(
      `SELECT id, organizer_id, title, status
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [eventId]
    );

    if (eventResult.rowCount === 0) {
      await client.query("ROLLBACK");
      throw createHttpError(404, "Event not found.");
    }

    const lockedEvent = eventResult.rows[0];
    await assertEventCheckInPermission(client, lockedEvent, user);

    const regResult = await client.query(
      `SELECT
         r.id,
         r.event_id,
         r.status,
         u.full_name AS participant_name
       FROM registrations r
       JOIN users u ON u.id = r.participant_id
       WHERE r.id = $1
       FOR UPDATE OF r`,
      [registrationId]
    );

    if (regResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return {
        httpStatus: 404,
        body: buildCheckInErrorPayload(
          "REGISTRATION_NOT_FOUND",
          "No registration was found with that registration ID."
        ),
      };
    }

    const regRow = regResult.rows[0];
    if (regRow.event_id !== eventId) {
      await client.query("ROLLBACK");
      return {
        httpStatus: 409,
        body: buildCheckInErrorPayload(
          "WRONG_EVENT",
          "This registration belongs to a different event."
        ),
      };
    }

    const passResult = await client.query(
      `SELECT id, registration_id, pass_code, status
       FROM passes
       WHERE registration_id = $1
       FOR UPDATE`,
      [registrationId]
    );

    const lockedPass = passResult.rowCount > 0 ? passResult.rows[0] : null;
    const outcome = await performLockedCheckIn({
      client,
      lockedEvent,
      lockedRegistration: regRow,
      lockedPass,
      participantName: regRow.participant_name,
      user,
      method: "MANUAL_CODE",
    });

    if (outcome.httpStatus === 200) {
      await client.query("COMMIT");
    } else {
      await client.query("ROLLBACK");
    }

    return outcome;
  } catch (error) {
    await client.query("ROLLBACK");
    if (error?.code === "23505") {
      return {
        httpStatus: 409,
        body: buildCheckInErrorPayload(
          "ALREADY_CHECKED_IN",
          "This participant has already been checked in."
        ),
      };
    }
    throw error;
  } finally {
    client.release();
  }
};

const lookupRegistrationForCheckIn = async (query = {}, user) => {
  const eventId = typeof query?.eventId === "string" ? query.eventId.trim() : "";
  const registrationId =
    typeof query?.registrationId === "string"
      ? query.registrationId.trim()
      : "";

  assertValidUuid(eventId, "event ID");
  assertValidUuid(registrationId, "registration ID");

  const db = requirePool();
  const eventRow = await fetchEventCore(db, eventId);
  if (!eventRow) {
    throw createHttpError(404, "Event not found.");
  }

  await assertEventCheckInPermission(db, eventRow, user);

  const result = await db.query(
    `SELECT
       r.id AS registration_id,
       r.event_id,
       r.status AS registration_status,
       r.registered_at,
       u.full_name AS participant_name,
       p.id AS pass_id,
       p.pass_code,
       p.status AS pass_status,
       a.id AS attendance_id,
       a.checked_in_at,
       a.check_in_method
     FROM registrations r
     JOIN users u ON u.id = r.participant_id
     LEFT JOIN passes p ON p.registration_id = r.id
     LEFT JOIN attendance a ON a.registration_id = r.id
     WHERE r.id = $1`,
    [registrationId]
  );

  if (result.rowCount === 0) {
    throw createHttpError(404, "No registration found with that ID.");
  }

  const row = result.rows[0];
  if (row.event_id !== eventId) {
    throw createHttpError(
      409,
      "This registration belongs to a different event."
    );
  }

  let canCheckIn = true;
  let ineligibleReason = null;

  if (eventRow.status === "CANCELLED") {
    canCheckIn = false;
    ineligibleReason = "This event has been cancelled.";
  } else if (eventRow.status === "COMPLETED") {
    canCheckIn = false;
    ineligibleReason = "This event has already completed.";
  } else if (eventRow.status !== "PUBLISHED") {
    canCheckIn = false;
    ineligibleReason = "This event is not published.";
  } else if (row.registration_status === "CANCELLED") {
    canCheckIn = false;
    ineligibleReason = "This registration has been cancelled.";
  } else if (row.registration_status !== "CONFIRMED") {
    canCheckIn = false;
    ineligibleReason = "Only confirmed registrations can be checked in.";
  } else if (!row.pass_id) {
    canCheckIn = false;
    ineligibleReason =
      "Participant has not generated their QR entry pass yet.";
  } else if (row.pass_status === "REVOKED") {
    canCheckIn = false;
    ineligibleReason = "This entry pass has been revoked.";
  } else if (row.attendance_id || row.pass_status === "USED") {
    canCheckIn = false;
    ineligibleReason = "This participant has already been checked in.";
  }

  return {
    registrationId: row.registration_id,
    registrationStatus: row.registration_status,
    registeredAt: row.registered_at,
    participantName: row.participant_name,
    eventId: eventRow.id,
    eventTitle: eventRow.title,
    eventStatus: eventRow.status,
    passCode: row.pass_code || null,
    passStatus: row.pass_status || "NOT_ISSUED",
    checkedIn: Boolean(row.attendance_id),
    checkedInAt: row.checked_in_at || null,
    checkInMethod: row.check_in_method || null,
    canCheckIn,
    ineligibleReason,
  };
};

const getRecentCheckIns = async (query = {}, user) => {
  const eventId = typeof query?.eventId === "string" ? query.eventId.trim() : "";
  assertValidUuid(eventId, "event ID");

  const db = requirePool();
  const eventRow = await fetchEventCore(db, eventId);
  if (!eventRow) {
    throw createHttpError(404, "Event not found.");
  }

  await assertEventCheckInPermission(db, eventRow, user);

  const rawLimit = Number.parseInt(String(query?.limit || "15"), 10);
  const limit = Number.isInteger(rawLimit)
    ? Math.min(Math.max(rawLimit, 1), 50)
    : 15;

  const result = await db.query(
    `SELECT
       a.id,
       a.registration_id,
       a.checked_in_at,
       a.check_in_method,
       u.full_name AS participant_name,
       p.pass_code,
       vb.full_name AS verified_by_name
     FROM attendance a
     JOIN registrations r ON r.id = a.registration_id
     JOIN users u ON u.id = r.participant_id
     JOIN passes p ON p.id = a.pass_id
     JOIN users vb ON vb.id = a.verified_by
     WHERE a.event_id = $1
     ORDER BY a.checked_in_at DESC
     LIMIT $2`,
    [eventId, limit]
  );

  return result.rows.map((row) => ({
    id: row.id,
    registrationId: row.registration_id,
    participantName: row.participant_name,
    passCode: row.pass_code,
    checkedInAt: row.checked_in_at,
    checkInMethod: row.check_in_method,
    verifiedByName: row.verified_by_name,
  }));
};

const getEventAttendanceReport = async (eventId, user, query = {}) => {
  const db = requirePool();
  assertValidUuid(eventId, "event ID");

  const eventRow = await fetchEventCore(db, eventId);
  if (!eventRow) {
    throw createHttpError(404, "Event not found.");
  }
  assertEventManagePermission(eventRow, user);

  const statusFilter =
    typeof query.status === "string" && query.status.trim()
      ? query.status.trim().toUpperCase()
      : "";
  if (statusFilter && !ATTENDANCE_FILTERS.has(statusFilter)) {
    throw createHttpError(400, "Invalid attendance status filter.");
  }

  const sortKey =
    typeof query.sort === "string" && ATTENDANCE_SORTS[query.sort]
      ? query.sort
      : "checked_in_desc";
  const orderBy = ATTENDANCE_SORTS[sortKey];

  const search = typeof query.search === "string" ? query.search.trim() : "";

  const statsResult = await db.query(
    `SELECT
       COUNT(*) FILTER (WHERE r.status = 'CONFIRMED')::int AS total_confirmed,
       COUNT(*) FILTER (WHERE r.status = 'CANCELLED')::int AS total_cancelled,
       COUNT(a.id)::int AS total_checked_in
     FROM registrations r
     LEFT JOIN attendance a ON a.registration_id = r.id
     WHERE r.event_id = $1`,
    [eventId]
  );

  const rawStats = statsResult.rows[0];
  const totalConfirmed = Number(rawStats.total_confirmed || 0);
  const totalCheckedIn = Number(rawStats.total_checked_in || 0);
  const totalCancelled = Number(rawStats.total_cancelled || 0);
  const notCheckedIn = Math.max(0, totalConfirmed - totalCheckedIn);
  const attendancePercentage =
    totalConfirmed > 0
      ? Math.round((totalCheckedIn / totalConfirmed) * 1000) / 10
      : 0;

  const conditions = ["r.event_id = $1"];
  const params = [eventId];

  if (statusFilter === "CHECKED_IN") {
    conditions.push("a.id IS NOT NULL");
  } else if (statusFilter === "PENDING") {
    conditions.push("r.status = 'CONFIRMED' AND a.id IS NULL");
  } else if (statusFilter === "CANCELLED") {
    conditions.push("r.status = 'CANCELLED'");
  }

  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(
      `(u.full_name ILIKE $${idx} OR u.email ILIKE $${idx} OR r.id::text ILIKE $${idx} OR COALESCE(p.pass_code, '') ILIKE $${idx})`
    );
  }

  const rowsResult = await db.query(
    `SELECT
       r.id AS registration_id,
       r.status AS registration_status,
       r.registered_at,
       u.full_name AS participant_name,
       u.email AS participant_email,
       p.pass_code,
       p.status AS pass_status,
       a.id AS attendance_id,
       a.checked_in_at,
       a.check_in_method,
       vb.full_name AS verified_by_name
     FROM registrations r
     JOIN users u ON u.id = r.participant_id
     LEFT JOIN passes p ON p.registration_id = r.id
     LEFT JOIN attendance a ON a.registration_id = r.id
     LEFT JOIN users vb ON vb.id = a.verified_by
     WHERE ${conditions.join(" AND ")}
     ORDER BY ${orderBy}`,
    params
  );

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
      status: eventRow.status,
    },
    summary: {
      totalConfirmed,
      totalCheckedIn,
      notCheckedIn,
      attendancePercentage,
      totalCancelled,
    },
    attendees: rowsResult.rows.map((row) => ({
      registrationId: row.registration_id,
      participantName: row.participant_name,
      participantEmail: row.participant_email,
      registrationStatus: row.registration_status,
      registeredAt: row.registered_at,
      passCode: row.pass_code || null,
      passStatus: row.pass_status || "NOT_ISSUED",
      checkedIn: Boolean(row.attendance_id),
      attendanceStatus: row.attendance_id
        ? "CHECKED_IN"
        : row.registration_status === "CANCELLED"
          ? "CANCELLED"
          : "PENDING",
      checkedInAt: row.checked_in_at || null,
      checkInMethod: row.check_in_method || null,
      verifiedByName: row.verified_by_name || null,
    })),
  };
};

const escapeCsvField = (value) => {
  const str = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replaceAll('"', '""')}"`;
};

const safeFilenameSlug = (title) =>
  String(title || "event")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "event";

const generateAttendanceCsv = async (eventId, user) => {
  const report = await getEventAttendanceReport(eventId, user, {
    sort: "name_asc",
  });

  const headers = [
    "Participant Name",
    "Email",
    "Registration ID",
    "Registration Status",
    "Pass Code",
    "Pass Status",
    "Attendance Status",
    "Check-in Time (UTC)",
    "Check-in Method",
    "Verified By",
  ];

  const lines = [headers.map(escapeCsvField).join(",")];

  for (const row of report.attendees) {
    const line = [
      row.participantName,
      row.participantEmail,
      row.registrationId,
      row.registrationStatus,
      row.passCode || "",
      row.passStatus,
      row.attendanceStatus,
      row.checkedInAt ? new Date(row.checkedInAt).toISOString() : "",
      row.checkInMethod || "",
      row.verifiedByName || "",
    ].map(escapeCsvField);
    lines.push(line.join(","));
  }

  return {
    filename: `EventSphere-Attendance-${safeFilenameSlug(report.event.title)}.csv`,
    content: lines.join("\r\n"),
  };
};

const formatReportDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return (
    new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "UTC",
    }).format(date) + " UTC"
  );
};

const generateAttendancePdf = async (eventId, user) => {
  const report = await getEventAttendanceReport(eventId, user, {
    sort: "name_asc",
  });

  const buffer = await new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margin: 36,
      info: {
        Title: `EventSphere Attendance Report - ${report.event.title}`,
        Author: "EventSphere",
      },
    });

    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - 72;

    doc.rect(0, 0, pageWidth, 84).fill("#1d3553");
    doc.rect(0, 84, pageWidth, 4).fill("#d78c39");

    doc
      .fillColor("#e8b875")
      .font("Helvetica-Bold")
      .fontSize(9)
      .text("EVENTSPHERE  ·  ATTENDANCE REPORT", 36, 20);

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(20)
      .text(report.event.title, 36, 36, { width: contentWidth - 180 });

    doc
      .fillColor("#c8d3df")
      .font("Helvetica")
      .fontSize(9.5)
      .text(
        `${report.event.venue}${report.event.location ? `, ${report.event.location}` : ""}  ·  ${formatReportDate(report.event.startTime)}`,
        36,
        62,
        { width: contentWidth }
      );

    let y = 104;
    const statWidth = (contentWidth - 30) / 4;
    const statCards = [
      { label: "CONFIRMED", value: String(report.summary.totalConfirmed) },
      { label: "CHECKED IN", value: String(report.summary.totalCheckedIn) },
      { label: "NOT CHECKED IN", value: String(report.summary.notCheckedIn) },
      {
        label: "ATTENDANCE RATE",
        value: `${report.summary.attendancePercentage}%`,
      },
    ];

    statCards.forEach((card, index) => {
      const x = 36 + index * (statWidth + 10);
      doc.roundedRect(x, y, statWidth, 50, 8).fillAndStroke("#faf8f2", "#e4ddd0");
      doc
        .fillColor("#84909e")
        .font("Helvetica-Bold")
        .fontSize(8)
        .text(card.label, x + 12, y + 10, { width: statWidth - 24 });
      doc
        .fillColor("#1d3553")
        .font("Helvetica-Bold")
        .fontSize(17)
        .text(card.value, x + 12, y + 24, { width: statWidth - 24 });
    });

    y += 68;
    const cols = [
      { label: "PARTICIPANT", x: 36, width: 120 },
      { label: "EMAIL", x: 158, width: 165 },
      { label: "REGISTRATION ID", x: 325, width: 145 },
      { label: "PASS", x: 472, width: 70 },
      { label: "STATUS", x: 544, width: 82 },
      { label: "CHECK-IN TIME", x: 628, width: 118 },
      { label: "METHOD", x: 748, width: 58 },
    ];

    const drawHeaderRow = (topY) => {
      doc.rect(36, topY, contentWidth, 24).fill("#1d3553");
      doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(7.5);
      cols.forEach((col) => {
        doc.text(col.label, col.x + 5, topY + 8, {
          width: col.width - 8,
          ellipsis: true,
        });
      });
      return topY + 24;
    };

    y = drawHeaderRow(y);

    if (report.attendees.length === 0) {
      doc
        .fillColor("#65758a")
        .font("Helvetica")
        .fontSize(10)
        .text("No registration records exist for this event.", 36, y + 18, {
          width: contentWidth,
          align: "center",
        });
    } else {
      report.attendees.forEach((row, index) => {
        if (y > doc.page.height - 60) {
          doc.addPage();
          y = drawHeaderRow(36);
        }

        if (index % 2 === 1) {
          doc.rect(36, y, contentWidth, 22).fill("#faf8f2");
        }
        doc
          .moveTo(36, y + 22)
          .lineTo(36 + contentWidth, y + 22)
          .strokeColor("#ece8de")
          .lineWidth(0.5)
          .stroke();

        doc.fillColor("#182b43").font("Helvetica").fontSize(7.5);
        doc.text(row.participantName, cols[0].x + 5, y + 7, {
          width: cols[0].width - 8,
          lineBreak: false,
          ellipsis: true,
        });
        doc.text(row.participantEmail, cols[1].x + 5, y + 7, {
          width: cols[1].width - 8,
          lineBreak: false,
          ellipsis: true,
        });
        doc.text(row.registrationId, cols[2].x + 5, y + 7, {
          width: cols[2].width - 8,
          lineBreak: false,
          ellipsis: true,
        });
        doc.text(row.passStatus, cols[3].x + 5, y + 7, {
          width: cols[3].width - 8,
          lineBreak: false,
          ellipsis: true,
        });
        doc.text(row.attendanceStatus, cols[4].x + 5, y + 7, {
          width: cols[4].width - 8,
          lineBreak: false,
          ellipsis: true,
        });
        doc.text(
          row.checkedInAt ? formatReportDate(row.checkedInAt) : "—",
          cols[5].x + 5,
          y + 7,
          {
            width: cols[5].width - 8,
            lineBreak: false,
            ellipsis: true,
          }
        );
        doc.text(row.checkInMethod || "—", cols[6].x + 5, y + 7, {
          width: cols[6].width - 8,
          lineBreak: false,
          ellipsis: true,
        });
        y += 22;
      });
    }

    doc
      .fillColor("#84909e")
      .font("Helvetica")
      .fontSize(7.5)
      .text(
        `Generated by EventSphere on ${formatReportDate(new Date().toISOString())}  ·  Report ID: ${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
        36,
        doc.page.height - 28,
        { width: contentWidth, align: "center" }
      );

    doc.end();
  });

  return {
    filename: `EventSphere-Attendance-${safeFilenameSlug(report.event.title)}.pdf`,
    buffer,
  };
};

export {
  isVolunteerAssignedToEvent,
  getAssignedEventsForVolunteer,
  listEventVolunteers,
  listAvailableVolunteersForEvent,
  assignVolunteerToEvent,
  removeVolunteerFromEvent,
  checkInByQrToken,
  checkInByManualRegistration,
  lookupRegistrationForCheckIn,
  getRecentCheckIns,
  getEventAttendanceReport,
  generateAttendanceCsv,
  generateAttendancePdf,
};
