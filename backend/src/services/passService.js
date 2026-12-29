import crypto from "node:crypto";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { pool } from "../config/database.js";
import env from "../config/env.js";
import { createHttpError } from "../middleware/errorHandler.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_FORMAT_REGEX = /^[A-Za-z0-9_-]{32,128}$/;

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

const getEncryptionKey = () => {
  if (env.passEncryptionKey && /^[0-9a-f]{64}$/i.test(env.passEncryptionKey)) {
    return Buffer.from(env.passEncryptionKey, "hex");
  }
  if (env.passEncryptionKey && env.passEncryptionKey.length >= 32) {
    return crypto
      .createHash("sha256")
      .update(env.passEncryptionKey, "utf8")
      .digest();
  }
  if (env.jwtSecret && env.jwtSecret.length >= 32) {
    return crypto
      .createHmac("sha256", env.jwtSecret)
      .update("eventsphere-pass-encryption-v1")
      .digest();
  }
  throw createHttpError(500, "Pass encryption service is not configured.");
};

const hashToken = (rawToken) =>
  crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");

const encryptToken = (rawToken) => {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(rawToken, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
};

const decryptToken = (ciphertext) => {
  if (!ciphertext || typeof ciphertext !== "string") {
    throw createHttpError(500, "Pass QR data is unavailable.");
  }
  const parts = ciphertext.split(".");
  if (parts.length !== 3) {
    throw createHttpError(500, "Pass QR data is corrupted.");
  }
  const key = getEncryptionKey();
  const iv = Buffer.from(parts[0], "base64url");
  const tag = Buffer.from(parts[1], "base64url");
  const encrypted = Buffer.from(parts[2], "base64url");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
};

const safeHexEqual = (leftHex, rightHex) => {
  if (
    typeof leftHex !== "string" ||
    typeof rightHex !== "string" ||
    !/^[0-9a-f]{64}$/i.test(leftHex) ||
    !/^[0-9a-f]{64}$/i.test(rightHex)
  ) {
    return false;
  }
  const left = Buffer.from(leftHex, "hex");
  const right = Buffer.from(rightHex, "hex");
  if (left.length !== right.length) {
    return false;
  }
  return crypto.timingSafeEqual(left, right);
};

const generatePassCode = () =>
  `ES-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

const generateRawToken = () => crypto.randomBytes(32).toString("base64url");

const renderQrDataUrl = async (rawToken) =>
  QRCode.toDataURL(rawToken, {
    type: "image/png",
    errorCorrectionLevel: "H",
    margin: 2,
    width: 320,
    color: {
      dark: "#1d3553",
      light: "#ffffff",
    },
  });

const renderQrPngBuffer = async (rawToken) =>
  QRCode.toBuffer(rawToken, {
    type: "png",
    errorCorrectionLevel: "H",
    margin: 2,
    width: 340,
    color: {
      dark: "#1d3553",
      light: "#ffffff",
    },
  });

const BASE_PASS_SELECT = `
  SELECT
    p.id,
    p.registration_id,
    p.pass_code,
    p.qr_token,
    p.token_ciphertext,
    p.status,
    p.issued_at,
    p.revoked_at,
    r.event_id,
    r.participant_id,
    r.status AS registration_status,
    r.registered_at,
    e.organizer_id AS event_organizer_id,
    e.title AS event_title,
    e.category AS event_category,
    e.venue AS event_venue,
    e.location AS event_location,
    e.poster_url AS event_poster_url,
    e.start_time AS event_start_time,
    e.end_time AS event_end_time,
    e.status AS event_status,
    u.full_name AS participant_name
  FROM passes p
  JOIN registrations r ON r.id = p.registration_id
  JOIN events e ON e.id = r.event_id
  JOIN users u ON u.id = r.participant_id
`;

const toPassResponse = (row, qrCodeDataUrl = null) => {
  const response = {
    id: row.id,
    registrationId: row.registration_id,
    passCode: row.pass_code,
    status: row.status,
    issuedAt: row.issued_at,
    revokedAt: row.revoked_at || null,
    registrationStatus: row.registration_status,
    participantName: row.participant_name,
    event: {
      id: row.event_id,
      title: row.event_title,
      category: row.event_category,
      venue: row.event_venue,
      location: row.event_location,
      posterUrl: row.event_poster_url || null,
      startTime: row.event_start_time,
      endTime: row.event_end_time,
      status: row.event_status,
    },
  };

  if (qrCodeDataUrl) {
    response.qrCodeDataUrl = qrCodeDataUrl;
  }

  return response;
};

const fetchRawPassById = async (db, passId) => {
  const result = await db.query(`${BASE_PASS_SELECT} WHERE p.id = $1`, [passId]);
  if (result.rowCount === 0) {
    return null;
  }
  return result.rows[0];
};

const generateOrRetrievePass = async (input = {}, user) => {
  if (!user || user.role !== "PARTICIPANT") {
    throw createHttpError(
      403,
      "Only participant accounts can generate entry passes."
    );
  }

  const registrationId = input?.registrationId;
  assertValidUuid(registrationId, "registration ID");
  getEncryptionKey();

  const db = requirePool();
  const client = await db.connect();
  let passId = null;
  let created = false;

  try {
    await client.query("BEGIN");

    const regResult = await client.query(
      `SELECT
         r.id,
         r.event_id,
         r.participant_id,
         r.status AS registration_status,
         e.status AS event_status
       FROM registrations r
       JOIN events e ON e.id = r.event_id
       WHERE r.id = $1
       FOR UPDATE OF r`,
      [registrationId]
    );

    if (regResult.rowCount === 0) {
      throw createHttpError(404, "Registration not found.");
    }

    const reg = regResult.rows[0];
    if (reg.participant_id !== user.id) {
      throw createHttpError(
        403,
        "You can only generate passes for your own registrations."
      );
    }

    if (reg.registration_status === "CANCELLED") {
      throw createHttpError(
        409,
        "Cannot generate a pass for a cancelled registration."
      );
    }

    if (reg.registration_status !== "CONFIRMED") {
      throw createHttpError(
        409,
        "Passes can only be generated for confirmed registrations."
      );
    }

    if (reg.event_status === "CANCELLED") {
      throw createHttpError(
        409,
        "Cannot generate a pass for a cancelled event."
      );
    }

    const existingPass = await client.query(
      "SELECT id, status FROM passes WHERE registration_id = $1 FOR UPDATE",
      [registrationId]
    );

    if (existingPass.rowCount > 0) {
      const existing = existingPass.rows[0];
      if (existing.status === "REVOKED") {
        throw createHttpError(
          409,
          "This pass has been revoked and cannot be reissued."
        );
      }
      passId = existing.id;
      await client.query("COMMIT");
    } else {
      const rawToken = generateRawToken();
      const tokenHash = hashToken(rawToken);
      const tokenCiphertext = encryptToken(rawToken);
      const passCode = generatePassCode();

      const insertResult = await client.query(
        `INSERT INTO passes (
           registration_id,
           pass_code,
           qr_token,
           token_ciphertext,
           status
         )
         VALUES ($1, $2, $3, $4, 'ACTIVE')
         RETURNING id`,
        [registrationId, passCode, tokenHash, tokenCiphertext]
      );

      passId = insertResult.rows[0].id;
      created = true;
      await client.query("COMMIT");
    }
  } catch (error) {
    await client.query("ROLLBACK");
    if (error?.code === "23505") {
      const retryExisting = await db.query(
        "SELECT id, status FROM passes WHERE registration_id = $1",
        [registrationId]
      );
      if (retryExisting.rowCount > 0 && retryExisting.rows[0].status !== "REVOKED") {
        passId = retryExisting.rows[0].id;
      } else {
        throw createHttpError(
          409,
          "Unable to generate pass due to a conflicting record."
        );
      }
    } else {
      throw error;
    }
  } finally {
    client.release();
  }

  const row = await fetchRawPassById(db, passId);
  if (!row) {
    throw createHttpError(404, "Pass not found.");
  }

  const rawToken = decryptToken(row.token_ciphertext);
  const qrCodeDataUrl = await renderQrDataUrl(rawToken);

  return {
    created,
    pass: toPassResponse(row, qrCodeDataUrl),
  };
};

const getParticipantPasses = async (user) => {
  const db = requirePool();
  const result = await db.query(
    `${BASE_PASS_SELECT}
     WHERE r.participant_id = $1
     ORDER BY p.issued_at DESC`,
    [user.id]
  );

  return result.rows.map((row) => toPassResponse(row, null));
};

const getPassById = async (passId, user) => {
  const db = requirePool();
  assertValidUuid(passId, "pass ID");

  const row = await fetchRawPassById(db, passId);
  if (!row) {
    throw createHttpError(404, "Pass not found.");
  }

  const isParticipantOwner =
    user.role === "PARTICIPANT" && row.participant_id === user.id;
  const isOrganizerOwner =
    user.role === "ORGANIZER" && row.event_organizer_id === user.id;
  const isAdmin = user.role === "ADMIN";

  if (!isParticipantOwner && !isOrganizerOwner && !isAdmin) {
    throw createHttpError(403, "You do not have permission to view this pass.");
  }

  let qrCodeDataUrl = null;
  if (
    isParticipantOwner &&
    row.status !== "REVOKED" &&
    row.registration_status === "CONFIRMED" &&
    row.token_ciphertext
  ) {
    const rawToken = decryptToken(row.token_ciphertext);
    qrCodeDataUrl = await renderQrDataUrl(rawToken);
  }

  return toPassResponse(row, qrCodeDataUrl);
};

const validatePassToken = async (input = {}, user) => {
  const rawToken = typeof input?.token === "string" ? input.token.trim() : "";
  if (!rawToken || !TOKEN_FORMAT_REGEX.test(rawToken)) {
    throw createHttpError(400, "Please provide a valid QR pass token.");
  }

  if (input?.eventId !== undefined && input?.eventId !== null && input?.eventId !== "") {
    assertValidUuid(input.eventId, "event ID");
  }

  const db = requirePool();
  const computedHash = hashToken(rawToken);

  const result = await db.query(
    `${BASE_PASS_SELECT} WHERE p.qr_token = $1`,
    [computedHash]
  );

  if (result.rowCount === 0) {
    return {
      httpStatus: 404,
      body: {
        valid: false,
        reason: "INVALID_TOKEN",
        message: "Invalid or unrecognized QR pass.",
      },
    };
  }

  const row = result.rows[0];
  if (!safeHexEqual(row.qr_token, computedHash)) {
    return {
      httpStatus: 404,
      body: {
        valid: false,
        reason: "INVALID_TOKEN",
        message: "Invalid or unrecognized QR pass.",
      },
    };
  }

  if (
    user.role === "ORGANIZER" &&
    row.event_organizer_id !== user.id
  ) {
    throw createHttpError(
      403,
      "You can only validate passes for your own events."
    );
  }

  if (user.role === "VOLUNTEER") {
    const assignment = await db.query(
      "SELECT id FROM event_volunteers WHERE event_id = $1 AND volunteer_id = $2",
      [row.event_id, user.id]
    );
    if (assignment.rowCount === 0) {
      throw createHttpError(
        403,
        "You are not assigned as a check-in volunteer for this event."
      );
    }
  }

  if (input?.eventId && row.event_id !== input.eventId) {
    return {
      httpStatus: 200,
      body: {
        valid: false,
        reason: "WRONG_EVENT",
        message: "This pass belongs to a different event.",
      },
    };
  }

  if (row.registration_status === "CANCELLED") {
    return {
      httpStatus: 200,
      body: {
        valid: false,
        reason: "REGISTRATION_CANCELLED",
        message: "This registration has been cancelled.",
      },
    };
  }

  if (row.event_status === "CANCELLED") {
    return {
      httpStatus: 200,
      body: {
        valid: false,
        reason: "EVENT_CANCELLED",
        message: "This event has been cancelled.",
      },
    };
  }

  if (row.status === "REVOKED") {
    return {
      httpStatus: 200,
      body: {
        valid: false,
        reason: "PASS_REVOKED",
        message: "This pass has been revoked.",
      },
    };
  }

  if (row.status === "USED") {
    return {
      httpStatus: 200,
      body: {
        valid: false,
        reason: "PASS_ALREADY_USED",
        message: "This pass has already been used for check-in.",
      },
    };
  }

  if (row.event_status === "COMPLETED") {
    return {
      httpStatus: 200,
      body: {
        valid: false,
        reason: "EVENT_COMPLETED",
        message: "This event has already completed.",
      },
    };
  }

  return {
    httpStatus: 200,
    body: {
      valid: true,
      message: "Pass is valid.",
      pass: {
        id: row.id,
        passCode: row.pass_code,
        status: row.status,
        issuedAt: row.issued_at,
        registrationId: row.registration_id,
        eventId: row.event_id,
        eventTitle: row.event_title,
        eventStartTime: row.event_start_time,
        venue: row.event_venue,
        location: row.event_location,
        attendeeName: row.participant_name,
      },
    },
  };
};

const formatTicketDateTime = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(date) + " UTC";
};

const buildTicketPdfBuffer = async (row, qrBuffer) =>
  new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 48,
      info: {
        Title: `EventSphere Ticket - ${row.pass_code}`,
        Author: "EventSphere",
      },
    });

    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - 96;

    doc.rect(0, 0, pageWidth, doc.page.height).fill("#faf8f2");

    doc.roundedRect(48, 48, contentWidth, 610, 14).fillAndStroke("#ffffff", "#e2ddd2");

    doc.save();
    doc.roundedRect(48, 48, contentWidth, 118, 14).clip();
    doc.rect(48, 48, contentWidth, 118).fill("#1d3553");
    doc.rect(48, 160, contentWidth, 6).fill("#d78c39");
    doc.restore();

    doc
      .fillColor("#e8b875")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text("EVENTSPHERE  ·  DIGITAL ENTRY TICKET", 76, 72, {
        width: contentWidth - 180,
      });

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(26)
      .text("EventSphere", 76, 94, { width: contentWidth - 180 });

    const badgeText = `PASS ${row.status}`;
    doc.roundedRect(pageWidth - 178, 84, 102, 28, 14).fill("#d78c39");
    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .text(badgeText, pageWidth - 178, 93, {
        width: 102,
        align: "center",
      });

    let y = 194;
    doc
      .fillColor("#bd792d")
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .text(String(row.event_category || "EVENT").toUpperCase(), 76, y);

    y += 18;
    doc
      .fillColor("#1d3553")
      .font("Helvetica-Bold")
      .fontSize(21)
      .text(row.event_title, 76, y, { width: contentWidth - 56 });

    y = doc.y + 18;
    doc
      .moveTo(76, y)
      .lineTo(pageWidth - 76, y)
      .strokeColor("#ece8de")
      .lineWidth(1)
      .stroke();

    y += 20;
    const drawField = (label, value, x, topY, width) => {
      doc
        .fillColor("#84909e")
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .text(label.toUpperCase(), x, topY, { width });
      doc
        .fillColor("#182b43")
        .font("Helvetica-Bold")
        .fontSize(11.5)
        .text(value, x, topY + 13, { width });
    };

    const leftX = 76;
    const rightX = 310;
    const colWidth = 210;

    drawField("Participant", row.participant_name, leftX, y, colWidth);
    drawField("Pass Code", row.pass_code, rightX, y, colWidth);

    y += 48;
    drawField(
      "Event Date & Time",
      formatTicketDateTime(row.event_start_time),
      leftX,
      y,
      colWidth
    );
    drawField(
      "Venue & Location",
      row.event_location
        ? `${row.event_venue}, ${row.event_location}`
        : row.event_venue,
      rightX,
      y,
      colWidth
    );

    y += 58;
    drawField("Registration ID", row.registration_id, leftX, y, contentWidth - 56);

    y += 48;
    doc
      .moveTo(76, y)
      .lineTo(pageWidth - 76, y)
      .dash(5, { space: 5 })
      .strokeColor("#d7cfc0")
      .lineWidth(1)
      .stroke();
    doc.undash();

    y += 24;
    const qrSize = 156;
    const qrX = (pageWidth - qrSize) / 2;
    doc.roundedRect(qrX - 10, y - 10, qrSize + 20, qrSize + 20, 10).fillAndStroke("#ffffff", "#ece8de");
    doc.image(qrBuffer, qrX, y, { width: qrSize, height: qrSize });

    y += qrSize + 22;
    doc
      .fillColor("#1d3553")
      .font("Helvetica-Bold")
      .fontSize(10.5)
      .text("Present this QR code at the event entrance for verification.", 76, y, {
        width: contentWidth - 56,
        align: "center",
      });

    y += 18;
    doc
      .fillColor("#65758a")
      .font("Helvetica")
      .fontSize(8.5)
      .text(
        `Status: ${row.status}  ·  Issued: ${formatTicketDateTime(row.issued_at)}`,
        76,
        y,
        {
          width: contentWidth - 56,
          align: "center",
        }
      );

    doc
      .fillColor("#84909e")
      .font("Helvetica")
      .fontSize(8)
      .text(
        "Generated by EventSphere. Do not share this ticket publicly. Valid for a single check-in only.",
        48,
        678,
        { width: contentWidth, align: "center" }
      );

    doc.end();
  });

const generateTicketPdf = async (passId, user) => {
  if (!user || user.role !== "PARTICIPANT") {
    throw createHttpError(
      403,
      "Only the owning participant can download this ticket."
    );
  }

  const db = requirePool();
  assertValidUuid(passId, "pass ID");

  const row = await fetchRawPassById(db, passId);
  if (!row) {
    throw createHttpError(404, "Pass not found.");
  }

  if (row.participant_id !== user.id) {
    throw createHttpError(
      403,
      "You do not have permission to download this ticket."
    );
  }

  if (row.registration_status === "CANCELLED") {
    throw createHttpError(
      409,
      "Cannot download a ticket for a cancelled registration."
    );
  }

  if (row.event_status === "CANCELLED") {
    throw createHttpError(
      409,
      "Cannot download a ticket for a cancelled event."
    );
  }

  if (row.status === "REVOKED") {
    throw createHttpError(
      409,
      "This pass has been revoked and cannot be downloaded."
    );
  }

  const rawToken = decryptToken(row.token_ciphertext);
  const qrBuffer = await renderQrPngBuffer(rawToken);
  const pdfBuffer = await buildTicketPdfBuffer(row, qrBuffer);

  return {
    filename: `EventSphere-Ticket-${row.pass_code}.pdf`,
    buffer: pdfBuffer,
  };
};

export {
  hashToken,
  safeHexEqual,
  generateOrRetrievePass,
  getParticipantPasses,
  getPassById,
  validatePassToken,
  generateTicketPdf,
};
