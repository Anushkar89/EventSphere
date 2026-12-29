import { api } from "./api";

const fetchAdminOverview = async () => {
  const response = await api.get("/admin/overview");
  return response.data;
};

const fetchAdminUsers = async (params = {}) => {
  const response = await api.get("/admin/users", { params });
  return response.data;
};

const updateAdminUserStatus = async (userId, isActive) => {
  const response = await api.patch(`/admin/users/${userId}/status`, {
    isActive,
  });
  return response.data;
};

const updateAdminUserRole = async (userId, role) => {
  const response = await api.patch(`/admin/users/${userId}/role`, { role });
  return response.data;
};

const fetchAuditLogs = async (params = {}) => {
  const response = await api.get("/admin/audit-logs", { params });
  return response.data;
};

const getAdminErrorMessage = (error, fallbackMessage) => {
  if (error?.response?.data?.error) {
    return error.response.data.error;
  }
  if (error?.request) {
    return "Unable to reach the server. Please make sure the backend is running.";
  }
  return fallbackMessage;
};

export {
  fetchAdminOverview,
  fetchAdminUsers,
  updateAdminUserStatus,
  updateAdminUserRole,
  fetchAuditLogs,
  getAdminErrorMessage,
};
