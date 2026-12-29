import { getHealthStatus } from "../services/healthService.js";

const healthCheck = async (req, res, next) => {
  try {
    const payload = await getHealthStatus();
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
};

export { healthCheck };
