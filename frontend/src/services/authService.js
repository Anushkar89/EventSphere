import { api, clearStoredToken, getStoredToken, setStoredToken } from "./api";

const registerRequest = async ({ fullName, email, password, role }) => {
  const response = await api.post("/auth/register", {
    fullName,
    email,
    password,
    role,
  });
  return response.data;
};

const loginRequest = async ({ email, password }) => {
  const response = await api.post("/auth/login", {
    email,
    password,
  });
  return response.data;
};

const fetchCurrentUser = async () => {
  const response = await api.get("/auth/me");
  return response.data.user;
};

const updateProfileRequest = async ({ fullName }) => {
  const response = await api.patch("/auth/profile", { fullName });
  return response.data;
};

const changePasswordRequest = async ({ currentPassword, newPassword }) => {
  const response = await api.patch("/auth/password", {
    currentPassword,
    newPassword,
  });
  return response.data;
};

const getAuthErrorMessage = (error, fallbackMessage) => {
  if (error?.response?.data?.error) {
    return error.response.data.error;
  }
  if (error?.request) {
    return "Unable to reach the server. Please make sure the backend is running.";
  }
  return fallbackMessage;
};

export {
  registerRequest,
  loginRequest,
  fetchCurrentUser,
  updateProfileRequest,
  changePasswordRequest,
  getAuthErrorMessage,
  getStoredToken,
  setStoredToken,
  clearStoredToken,
};
