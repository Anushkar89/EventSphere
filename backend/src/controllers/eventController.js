import {
  changeEventStatus,
  createEvent,
  deleteEvent,
  generateEventIcs,
  getEventById,
  getOrganizerAnalytics,
  getOrganizerEvents,
  getPublishedEvents,
  getRecommendedEvents,
  removeEventPoster,
  updateEvent,
  uploadEventPoster,
} from "../services/eventService.js";

const listPublishedEvents = async (req, res, next) => {
  try {
    const data = await getPublishedEvents(req.query);
    res.status(200).json(data);
  } catch (error) {
    next(error);
  }
};

const listRecommendations = async (req, res, next) => {
  try {
    const events = await getRecommendedEvents(req.user);
    res.status(200).json({ events });
  } catch (error) {
    next(error);
  }
};

const listMyEvents = async (req, res, next) => {
  try {
    const events = await getOrganizerEvents(req.user, req.query);
    res.status(200).json({ events });
  } catch (error) {
    next(error);
  }
};

const getAnalytics = async (req, res, next) => {
  try {
    const data = await getOrganizerAnalytics(req.user, req.query.scope);
    res.status(200).json(data);
  } catch (error) {
    next(error);
  }
};

const getEventDetails = async (req, res, next) => {
  try {
    const event = await getEventById(req.params.id, req.user);
    res.status(200).json({ event });
  } catch (error) {
    next(error);
  }
};

const downloadEventCalendar = async (req, res, next) => {
  try {
    const ics = await generateEventIcs(req.params.id, req.user);
    res.setHeader("Content-Type", "text/calendar; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${ics.filename}"`
    );
    res.status(200).send(ics.content);
  } catch (error) {
    next(error);
  }
};

const createNewEvent = async (req, res, next) => {
  try {
    const event = await createEvent(req.body, req.user);
    res.status(201).json({
      message: "Event created successfully.",
      event,
    });
  } catch (error) {
    next(error);
  }
};

const updateExistingEvent = async (req, res, next) => {
  try {
    const event = await updateEvent(req.params.id, req.body, req.user);
    res.status(200).json({
      message: "Event updated successfully.",
      event,
    });
  } catch (error) {
    next(error);
  }
};

const uploadPoster = async (req, res, next) => {
  try {
    const event = await uploadEventPoster(req.params.id, req.file, req.user);
    res.status(200).json({
      message: "Event poster uploaded successfully.",
      event,
    });
  } catch (error) {
    next(error);
  }
};

const deletePoster = async (req, res, next) => {
  try {
    const event = await removeEventPoster(req.params.id, req.user);
    res.status(200).json({
      message: "Event poster removed.",
      event,
    });
  } catch (error) {
    next(error);
  }
};

const publishEvent = async (req, res, next) => {
  try {
    const event = await changeEventStatus(req.params.id, "PUBLISHED", req.user);
    res.status(200).json({
      message: "Event published successfully.",
      event,
    });
  } catch (error) {
    next(error);
  }
};

const unpublishEvent = async (req, res, next) => {
  try {
    const event = await changeEventStatus(req.params.id, "DRAFT", req.user);
    res.status(200).json({
      message: "Event moved back to draft.",
      event,
    });
  } catch (error) {
    next(error);
  }
};

const cancelEvent = async (req, res, next) => {
  try {
    const event = await changeEventStatus(req.params.id, "CANCELLED", req.user);
    res.status(200).json({
      message: "Event cancelled successfully.",
      event,
    });
  } catch (error) {
    next(error);
  }
};

const removeEvent = async (req, res, next) => {
  try {
    const deleted = await deleteEvent(req.params.id, req.user);
    res.status(200).json({
      message: "Event deleted successfully.",
      deleted,
    });
  } catch (error) {
    next(error);
  }
};

export {
  listPublishedEvents,
  listRecommendations,
  listMyEvents,
  getAnalytics,
  getEventDetails,
  downloadEventCalendar,
  createNewEvent,
  updateExistingEvent,
  uploadPoster,
  deletePoster,
  publishEvent,
  unpublishEvent,
  cancelEvent,
  removeEvent,
};
