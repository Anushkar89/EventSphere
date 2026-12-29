import { api } from "./api";

const PASS_STATUS_LABELS = {
  ACTIVE: "Active",
  USED: "Used",
  REVOKED: "Revoked",
};

const generatePassRequest = async (registrationId) => {
  const response = await api.post("/passes/generate", { registrationId });
  return response.data;
};

const fetchMyPasses = async () => {
  const response = await api.get("/passes/mine");
  return response.data.passes || [];
};

const fetchPassById = async (passId) => {
  const response = await api.get(`/passes/${passId}`);
  return response.data.pass;
};

const downloadTicketPdf = async (passId, passCode) => {
  const response = await api.get(`/passes/${passId}/ticket`, {
    responseType: "blob",
  });

  const blob = new Blob([response.data], { type: "application/pdf" });
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = `EventSphere-Ticket-${passCode || passId}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1000);
};

const getPassErrorMessage = async (error, fallbackMessage) => {
  if (error?.response?.data instanceof Blob) {
    try {
      const text = await error.response.data.text();
      const parsed = JSON.parse(text);
      if (parsed?.error) {
        return parsed.error;
      }
    } catch {
      return fallbackMessage;
    }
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
  PASS_STATUS_LABELS,
  generatePassRequest,
  fetchMyPasses,
  fetchPassById,
  downloadTicketPdf,
  getPassErrorMessage,
};
