import { api } from "./api";

const ATTENDANCE_STATUS_LABELS = {
  CHECKED_IN: "Checked In",
  PENDING: "Not Checked In",
  CANCELLED: "Cancelled",
};

const CHECK_IN_METHOD_LABELS = {
  QR_SCAN: "QR Scan",
  MANUAL_CODE: "Manual ID",
};

const ATTENDANCE_SORT_OPTIONS = [
  { value: "checked_in_desc", label: "Latest Check-in" },
  { value: "name_asc", label: "Name (A–Z)" },
  { value: "name_desc", label: "Name (Z–A)" },
  { value: "registered_desc", label: "Newest Registered" },
  { value: "registered_asc", label: "Oldest Registered" },
];

const fetchAssignedEvents = async () => {
  const response = await api.get("/attendance/assigned-events");
  return response.data.events || [];
};

const checkInByQrRequest = async ({ eventId, token }) => {
  const response = await api.post("/attendance/check-in", { eventId, token });
  return response.data;
};

const lookupRegistrationRequest = async ({ eventId, registrationId }) => {
  const response = await api.get("/attendance/lookup", {
    params: { eventId, registrationId },
  });
  return response.data.record;
};

const manualCheckInRequest = async ({ eventId, registrationId }) => {
  const response = await api.post("/attendance/manual-check-in", {
    eventId,
    registrationId,
  });
  return response.data;
};

const fetchRecentCheckIns = async (eventId, limit = 15) => {
  const response = await api.get("/attendance/recent", {
    params: { eventId, limit },
  });
  return response.data.checkIns || [];
};

const fetchEventAttendance = async (eventId, params = {}) => {
  const response = await api.get(`/events/${eventId}/attendance`, { params });
  return response.data;
};

const fetchEventVolunteers = async (eventId) => {
  const response = await api.get(`/events/${eventId}/volunteers`);
  return response.data.volunteers || [];
};

const fetchAvailableVolunteers = async (eventId, params = {}) => {
  const response = await api.get(`/events/${eventId}/volunteers/available`, {
    params,
  });
  return response.data.volunteers || [];
};

const assignVolunteerRequest = async (eventId, payload) => {
  const body = typeof payload === "string" ? { email: payload } : payload;
  const response = await api.post(`/events/${eventId}/volunteers`, body);
  return response.data;
};

const removeVolunteerRequest = async (eventId, volunteerId) => {
  const response = await api.delete(
    `/events/${eventId}/volunteers/${volunteerId}`
  );
  return response.data;
};

const triggerBlobDownload = (data, mimeType, filename) => {
  const blob = new Blob([data], { type: mimeType });
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1000);
};

const extractFilename = (headers, fallback) => {
  const disposition = headers?.["content-disposition"] || "";
  const match = /filename="([^"]+)"/i.exec(disposition);
  return match ? match[1] : fallback;
};

const downloadAttendanceCsv = async (eventId) => {
  const response = await api.get(`/events/${eventId}/attendance/export/csv`, {
    responseType: "blob",
  });
  const filename = extractFilename(
    response.headers,
    `EventSphere-Attendance-${eventId}.csv`
  );
  triggerBlobDownload(response.data, "text/csv;charset=utf-8", filename);
};

const downloadAttendancePdf = async (eventId) => {
  const response = await api.get(`/events/${eventId}/attendance/export/pdf`, {
    responseType: "blob",
  });
  const filename = extractFilename(
    response.headers,
    `EventSphere-Attendance-${eventId}.pdf`
  );
  triggerBlobDownload(response.data, "application/pdf", filename);
};

const getAttendanceErrorMessage = async (error, fallbackMessage) => {
  if (error?.response?.data instanceof Blob) {
    try {
      const text = await error.response.data.text();
      const parsed = JSON.parse(text);
      if (parsed?.error || parsed?.message) {
        return parsed.error || parsed.message;
      }
    } catch {
      return fallbackMessage;
    }
  }
  if (error?.response?.data?.message) {
    return error.response.data.message;
  }
  if (error?.response?.data?.error) {
    return error.response.data.error;
  }
  if (error?.request) {
    return "Unable to reach the server. Please make sure the backend is running.";
  }
  return fallbackMessage;
};

export {
  ATTENDANCE_STATUS_LABELS,
  CHECK_IN_METHOD_LABELS,
  ATTENDANCE_SORT_OPTIONS,
  fetchAssignedEvents,
  checkInByQrRequest,
  lookupRegistrationRequest,
  manualCheckInRequest,
  fetchRecentCheckIns,
  fetchEventAttendance,
  fetchEventVolunteers,
  fetchAvailableVolunteers,
  assignVolunteerRequest,
  removeVolunteerRequest,
  downloadAttendanceCsv,
  downloadAttendancePdf,
  getAttendanceErrorMessage,
};
