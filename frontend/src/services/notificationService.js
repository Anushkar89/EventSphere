import { api } from "./api";

const fetchNotifications = async (params = {}) => {
  const response = await api.get("/notifications", { params });
  return response.data;
};

const markNotificationReadRequest = async (id) => {
  const response = await api.patch(`/notifications/${id}/read`);
  return response.data;
};

const markAllNotificationsReadRequest = async () => {
  const response = await api.patch("/notifications/read-all");
  return response.data;
};

export {
  fetchNotifications,
  markNotificationReadRequest,
  markAllNotificationsReadRequest,
};
