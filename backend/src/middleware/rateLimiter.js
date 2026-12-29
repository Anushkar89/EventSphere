import { rateLimit } from "express-rate-limit";

const createLimiter = (windowMs, max, message) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: message },
    skip: () => process.env.DISABLE_RATE_LIMIT === "true",
  });

const apiLimiter = createLimiter(
  15 * 60 * 1000,
  600,
  "Too many requests. Please slow down and try again shortly."
);

const authLimiter = createLimiter(
  15 * 60 * 1000,
  40,
  "Too many authentication attempts. Please try again in a few minutes."
);

export { apiLimiter, authLimiter };
