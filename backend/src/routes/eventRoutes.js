import { Router } from "express";
import {
  assignVolunteer,
  exportAttendanceCsv,
  exportAttendancePdf,
  getEventAttendance,
  listAvailableVolunteers,
  listVolunteers,
  removeVolunteer,
} from "../controllers/attendanceController.js";
import {
  cancelEvent,
  createNewEvent,
  deletePoster,
  downloadEventCalendar,
  getAnalytics,
  getEventDetails,
  listMyEvents,
  listPublishedEvents,
  listRecommendations,
  publishEvent,
  removeEvent,
  unpublishEvent,
  updateExistingEvent,
  uploadPoster,
} from "../controllers/eventController.js";
import { listEventRegistrations } from "../controllers/registrationController.js";
import {
  authenticate,
  authorizeRoles,
  optionalAuthenticate,
} from "../middleware/authMiddleware.js";
import { handlePosterUpload } from "../services/uploadService.js";

const router = Router();

router.get("/", listPublishedEvents);
router.get("/recommendations", optionalAuthenticate, listRecommendations);
router.get(
  "/analytics/overview",
  authenticate,
  authorizeRoles("ORGANIZER", "ADMIN"),
  getAnalytics
);
router.get(
  "/mine",
  authenticate,
  authorizeRoles("ORGANIZER", "ADMIN"),
  listMyEvents
);
router.get("/:id/calendar.ics", optionalAuthenticate, downloadEventCalendar);
router.get(
  "/:id/registrations",
  authenticate,
  authorizeRoles("ORGANIZER", "ADMIN"),
  listEventRegistrations
);
router.get(
  "/:id/attendance/export/csv",
  authenticate,
  authorizeRoles("ORGANIZER", "ADMIN"),
  exportAttendanceCsv
);
router.get(
  "/:id/attendance/export/pdf",
  authenticate,
  authorizeRoles("ORGANIZER", "ADMIN"),
  exportAttendancePdf
);
router.get(
  "/:id/attendance",
  authenticate,
  authorizeRoles("ORGANIZER", "ADMIN"),
  getEventAttendance
);
router.get(
  "/:id/volunteers/available",
  authenticate,
  authorizeRoles("ORGANIZER", "ADMIN"),
  listAvailableVolunteers
);
router.get(
  "/:id/volunteers",
  authenticate,
  authorizeRoles("ORGANIZER", "ADMIN"),
  listVolunteers
);
router.post(
  "/:id/volunteers",
  authenticate,
  authorizeRoles("ORGANIZER", "ADMIN"),
  assignVolunteer
);
router.delete(
  "/:id/volunteers/:volunteerId",
  authenticate,
  authorizeRoles("ORGANIZER", "ADMIN"),
  removeVolunteer
);
router.post(
  "/:id/poster",
  authenticate,
  authorizeRoles("ORGANIZER", "ADMIN"),
  handlePosterUpload,
  uploadPoster
);
router.delete(
  "/:id/poster",
  authenticate,
  authorizeRoles("ORGANIZER", "ADMIN"),
  deletePoster
);
router.get("/:id", optionalAuthenticate, getEventDetails);

router.post(
  "/",
  authenticate,
  authorizeRoles("ORGANIZER", "ADMIN"),
  createNewEvent
);
router.put(
  "/:id",
  authenticate,
  authorizeRoles("ORGANIZER", "ADMIN"),
  updateExistingEvent
);
router.patch(
  "/:id/publish",
  authenticate,
  authorizeRoles("ORGANIZER", "ADMIN"),
  publishEvent
);
router.patch(
  "/:id/unpublish",
  authenticate,
  authorizeRoles("ORGANIZER", "ADMIN"),
  unpublishEvent
);
router.patch(
  "/:id/cancel",
  authenticate,
  authorizeRoles("ORGANIZER", "ADMIN"),
  cancelEvent
);
router.delete(
  "/:id",
  authenticate,
  authorizeRoles("ORGANIZER", "ADMIN"),
  removeEvent
);

export default router;
