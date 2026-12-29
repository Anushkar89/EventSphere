import { checkDatabaseConnection } from "../config/database.js";
import env from "../config/env.js";

const getHealthStatus = async () => {
  const database = await checkDatabaseConnection();

  return {
    status: "ok",
    service: "eventsphere-backend",
    environment: env.nodeEnv,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    database,
  };
};

export { getHealthStatus };
