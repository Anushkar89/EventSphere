import { checkDatabaseConnection } from "../config/database.js";
import env from "../config/env.js";
import { getEmailServiceStatus } from "./emailService.js";
import { getStorageStatus } from "./uploadService.js";

const getHealthStatus = async () => {
  const database = await checkDatabaseConnection();

  return {
    status: "ok",
    service: "eventsphere-backend",
    environment: env.nodeEnv,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    database,
    storage: getStorageStatus(),
    email: getEmailServiceStatus(),
  };
};

export { getHealthStatus };
