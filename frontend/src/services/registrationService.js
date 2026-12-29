import { api } from "./api";

const REGISTRATION_STATUS_LABELS = {
  CONFIRMED: "Confirmed",
  CANCELLED: "Cancelled",
  WAITLISTED: "Waitlisted",
};

const registerForEventRequest = async (eventId) => {
  const response = await api.post("/registrations", { eventId });
  return response.data;
};

const fetchMyRegistrations = async (params = {}) => {
  const response = await api.get("/registrations/mine", { params });
  return {
    summary: response.data.summary || {
      total: 0,
      upcoming: 0,
      completed: 0,
      cancelled: 0,
    },
    registrations: response.data.registrations || [],
  };
};

const fetchRegistrationById = async (registrationId) => {
  const response = await api.get(`/registrations/${registrationId}`);
  return response.data.registration;
};

const cancelRegistrationRequest = async (registrationId) => {
  const response = await api.patch(`/registrations/${registrationId}/cancel`);
  return response.data;
};

const fetchEventRegistrations = async (eventId, params = {}) => {
  const response = await api.get(`/events/${eventId}/registrations`, {
    params,
  });
  return response.data;
};

const getRegistrationErrorMessage = (error, fallbackMessage) => {
  if (error?.response?.data?.error) {
    return error.response.data.error;
  }
  if (error?.request) {
    return "Unable to reach the server. Please make sure the backend is running.";
  }
  return fallbackMessage;
};

export {
  REGISTRATION_STATUS_LABELS,
  registerForEventRequest,
  fetchMyRegistrations,
  fetchRegistrationById,
  cancelRegistrationRequest,
  fetchEventRegistrations,
  getRegistrationErrorMessage,
};
