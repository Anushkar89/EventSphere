import { api, API_BASE_URL } from "./api";

const EVENT_CATEGORIES = [
  "Technology",
  "Business",
  "Music",
  "Competitions",
  "Workshop",
  "Seminar",
  "Conference",
  "Community",
  "Sports",
  "Arts",
];

const SORT_OPTIONS = [
  { value: "date_asc", label: "Soonest First" },
  { value: "date_desc", label: "Latest First" },
  { value: "newest", label: "Newest Added" },
  { value: "title_asc", label: "Title (A–Z)" },
  { value: "capacity_desc", label: "Highest Capacity" },
];

const STATUS_LABELS = {
  DRAFT: "Draft",
  PUBLISHED: "Published",
  CANCELLED: "Cancelled",
  COMPLETED: "Completed",
};

const resolvePosterUrl = (posterUrl) => {
  if (!posterUrl) {
    return null;
  }
  if (posterUrl.startsWith("/api/")) {
    const baseWithoutApi = API_BASE_URL.replace(/\/api$/, "");
    return `${baseWithoutApi}${posterUrl}`;
  }
  return posterUrl;
};

const fetchPublishedEventsPage = async (params = {}) => {
  const response = await api.get("/events", { params });
  return {
    events: response.data.events || [],
    pagination: response.data.pagination || {
      page: 1,
      limit: 9,
      total: (response.data.events || []).length,
      totalPages: 1,
    },
  };
};

const fetchPublishedEvents = async (params = {}) => {
  const data = await fetchPublishedEventsPage(params);
  return data.events;
};

const fetchRecommendedEvents = async () => {
  const response = await api.get("/events/recommendations");
  return response.data.events || [];
};

const fetchOrganizerAnalytics = async (scope = "mine") => {
  const response = await api.get("/events/analytics/overview", {
    params: { scope },
  });
  return response.data;
};

const fetchMyEvents = async (params = {}) => {
  const response = await api.get("/events/mine", { params });
  return response.data.events || [];
};

const fetchEventById = async (eventId) => {
  const response = await api.get(`/events/${eventId}`);
  return response.data.event;
};

const createEventRequest = async (payload) => {
  const response = await api.post("/events", payload);
  return response.data;
};

const updateEventRequest = async (eventId, payload) => {
  const response = await api.put(`/events/${eventId}`, payload);
  return response.data;
};

const uploadEventPosterRequest = async (eventId, file) => {
  const formData = new FormData();
  formData.append("poster", file);
  const response = await api.post(`/events/${eventId}/poster`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
};

const removeEventPosterRequest = async (eventId) => {
  const response = await api.delete(`/events/${eventId}/poster`);
  return response.data;
};

const publishEventRequest = async (eventId) => {
  const response = await api.patch(`/events/${eventId}/publish`);
  return response.data;
};

const unpublishEventRequest = async (eventId) => {
  const response = await api.patch(`/events/${eventId}/unpublish`);
  return response.data;
};

const cancelEventRequest = async (eventId) => {
  const response = await api.patch(`/events/${eventId}/cancel`);
  return response.data;
};

const deleteEventRequest = async (eventId) => {
  const response = await api.delete(`/events/${eventId}`);
  return response.data;
};

const downloadEventCalendar = async (eventId, title) => {
  const response = await api.get(`/events/${eventId}/calendar.ics`, {
    responseType: "blob",
  });
  const blob = new Blob([response.data], { type: "text/calendar;charset=utf-8" });
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  const slug =
    String(title || "event")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "event";
  link.href = objectUrl;
  link.download = `EventSphere-${slug}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1000);
};

const getEventErrorMessage = (error, fallbackMessage) => {
  if (error?.response?.data?.error) {
    return error.response.data.error;
  }
  if (error?.request) {
    return "Unable to reach the server. Please make sure the backend is running.";
  }
  return fallbackMessage;
};

const formatDateTime = (value) => {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

const formatShortDate = (value) => {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
};

const toDateTimeLocalValue = (isoValue) => {
  if (!isoValue) {
    return "";
  }
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

export {
  EVENT_CATEGORIES,
  SORT_OPTIONS,
  STATUS_LABELS,
  resolvePosterUrl,
  fetchPublishedEventsPage,
  fetchPublishedEvents,
  fetchRecommendedEvents,
  fetchOrganizerAnalytics,
  fetchMyEvents,
  fetchEventById,
  createEventRequest,
  updateEventRequest,
  uploadEventPosterRequest,
  removeEventPosterRequest,
  publishEventRequest,
  unpublishEventRequest,
  cancelEventRequest,
  deleteEventRequest,
  downloadEventCalendar,
  getEventErrorMessage,
  formatDateTime,
  formatShortDate,
  toDateTimeLocalValue,
};
