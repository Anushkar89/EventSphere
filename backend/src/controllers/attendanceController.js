import {
  assignVolunteerToEvent,
  checkInByManualRegistration,
  checkInByQrToken,
  generateAttendanceCsv,
  generateAttendancePdf,
  getAssignedEventsForVolunteer,
  getEventAttendanceReport,
  getRecentCheckIns,
  listAvailableVolunteersForEvent,
  listEventVolunteers,
  lookupRegistrationForCheckIn,
  removeVolunteerFromEvent,
} from "../services/attendanceService.js";
import { recordAuditLog } from "../services/auditService.js";
import { sendEmail } from "../services/emailService.js";
import { createNotification } from "../services/notificationService.js";

const listAssignedEvents = async (req, res, next) => {
  try {
    const events = await getAssignedEventsForVolunteer(req.user);
    res.status(200).json({ events });
  } catch (error) {
    next(error);
  }
};

const listVolunteers = async (req, res, next) => {
  try {
    const volunteers = await listEventVolunteers(req.params.id, req.user);
    res.status(200).json({ volunteers });
  } catch (error) {
    next(error);
  }
};

const listAvailableVolunteers = async (req, res, next) => {
  try {
    const volunteers = await listAvailableVolunteersForEvent(
      req.params.id,
      req.query,
      req.user
    );
    res.status(200).json({ volunteers });
  } catch (error) {
    next(error);
  }
};

const assignVolunteer = async (req, res, next) => {
  try {
    const assignment = await assignVolunteerToEvent(
      req.params.id,
      req.body,
      req.user
    );
    if (assignment.accountCreated) {
      await recordAuditLog({
        actorId: req.user.id,
        action: "VOLUNTEER_ACCOUNT_CREATED",
        entityType: "USER",
        entityId: assignment.volunteerId,
        details: {
          email: assignment.email,
          eventId: req.params.id,
          requiresPasswordSetup: assignment.requiresPasswordSetup,
        },
      });
    }
    await recordAuditLog({
      actorId: req.user.id,
      action: "VOLUNTEER_ASSIGNED",
      entityType: "EVENT",
      entityId: req.params.id,
      details: {
        volunteerId: assignment.volunteerId,
        email: assignment.email,
        accountCreated: assignment.accountCreated,
      },
    });
    await createNotification({
      userId: assignment.volunteerId,
      type: "VOLUNTEER_ASSIGNED",
      title: "Assigned as Event Volunteer",
      message: `You have been assigned as a check-in volunteer for "${assignment.eventTitle}". Open your Check-in Workspace to verify passes.`,
      relatedEventId: req.params.id,
    });
    sendEmail({
      to: assignment.email,
      subject: `Volunteer Assignment: ${assignment.eventTitle}`,
      heading: "You have been assigned to an event",
      lines: [
        `Hello ${assignment.fullName},`,
        `${req.user.fullName} has assigned you as a check-in volunteer for ${assignment.eventTitle}.`,
        "Sign in to EventSphere and open your Check-in Workspace to view this event.",
      ],
    }).catch(() => {});

    const message = assignment.accountCreated
      ? assignment.requiresPasswordSetup
        ? "Volunteer account created and assigned. Because no initial password was set, an administrator must assign a password before the volunteer can sign in."
        : "New volunteer account created and assigned to event successfully."
      : "Volunteer assigned to event successfully.";

    res.status(201).json({
      message,
      assignment,
    });
  } catch (error) {
    next(error);
  }
};

const removeVolunteer = async (req, res, next) => {
  try {
    const removed = await removeVolunteerFromEvent(
      req.params.id,
      req.params.volunteerId,
      req.user
    );
    await recordAuditLog({
      actorId: req.user.id,
      action: "VOLUNTEER_REMOVED",
      entityType: "EVENT",
      entityId: req.params.id,
      details: { volunteerId: req.params.volunteerId },
    });
    await createNotification({
      userId: req.params.volunteerId,
      type: "VOLUNTEER_REMOVED",
      title: "Volunteer Assignment Removed",
      message: `You are no longer assigned as a check-in volunteer for "${removed.eventTitle}".`,
      relatedEventId: req.params.id,
    });
    res.status(200).json({
      message: "Volunteer removed from event.",
      removed,
    });
  } catch (error) {
    next(error);
  }
};

const checkInQr = async (req, res, next) => {
  try {
    const result = await checkInByQrToken(req.body, req.user);
    res.status(result.httpStatus).json(result.body);
  } catch (error) {
    next(error);
  }
};

const checkInManual = async (req, res, next) => {
  try {
    const result = await checkInByManualRegistration(req.body, req.user);
    res.status(result.httpStatus).json(result.body);
  } catch (error) {
    next(error);
  }
};

const lookupRegistration = async (req, res, next) => {
  try {
    const result = await lookupRegistrationForCheckIn(req.query, req.user);
    res.status(200).json({ record: result });
  } catch (error) {
    next(error);
  }
};

const recentCheckIns = async (req, res, next) => {
  try {
    const checkIns = await getRecentCheckIns(req.query, req.user);
    res.status(200).json({ checkIns });
  } catch (error) {
    next(error);
  }
};

const getEventAttendance = async (req, res, next) => {
  try {
    const report = await getEventAttendanceReport(
      req.params.id,
      req.user,
      req.query
    );
    res.status(200).json(report);
  } catch (error) {
    next(error);
  }
};

const exportAttendanceCsv = async (req, res, next) => {
  try {
    const csv = await generateAttendanceCsv(req.params.id, req.user);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${csv.filename}"`
    );
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send(csv.content);
  } catch (error) {
    next(error);
  }
};

const exportAttendancePdf = async (req, res, next) => {
  try {
    const pdf = await generateAttendancePdf(req.params.id, req.user);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${pdf.filename}"`
    );
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send(pdf.buffer);
  } catch (error) {
    next(error);
  }
};

export {
  listAssignedEvents,
  listVolunteers,
  listAvailableVolunteers,
  assignVolunteer,
  removeVolunteer,
  checkInQr,
  checkInManual,
  lookupRegistration,
  recentCheckIns,
  getEventAttendance,
  exportAttendanceCsv,
  exportAttendancePdf,
};
