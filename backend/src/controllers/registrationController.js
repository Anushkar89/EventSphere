import {
  cancelRegistration,
  getEventRegistrations,
  getParticipantRegistrations,
  getRegistrationById,
  registerParticipant,
} from "../services/registrationService.js";

const registerForEvent = async (req, res, next) => {
  try {
    const registration = await registerParticipant(req.body, req.user);
    const isWaitlisted = registration.status === "WAITLISTED";
    res.status(201).json({
      message: isWaitlisted
        ? `Event is full. You have been added to the waitlist at position #${registration.waitlistPosition}.`
        : "Registration confirmed successfully.",
      registration,
      waitlisted: isWaitlisted,
    });
  } catch (error) {
    next(error);
  }
};

const listMyRegistrations = async (req, res, next) => {
  try {
    const result = await getParticipantRegistrations(req.user, req.query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

const getRegistrationDetails = async (req, res, next) => {
  try {
    const registration = await getRegistrationById(req.params.id, req.user);
    res.status(200).json({ registration });
  } catch (error) {
    next(error);
  }
};

const cancelMyRegistration = async (req, res, next) => {
  try {
    const registration = await cancelRegistration(req.params.id, req.user);
    res.status(200).json({
      message: "Registration cancelled successfully.",
      registration,
    });
  } catch (error) {
    next(error);
  }
};

const listEventRegistrations = async (req, res, next) => {
  try {
    const result = await getEventRegistrations(
      req.params.id,
      req.user,
      req.query
    );
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export {
  registerForEvent,
  listMyRegistrations,
  getRegistrationDetails,
  cancelMyRegistration,
  listEventRegistrations,
};
