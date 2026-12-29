const createHttpError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const notFoundHandler = (req, res) => {
  res.status(404).json({
    error: "Route not found",
    path: req.originalUrl,
  });
};

const errorHandler = (err, req, res, _next) => {
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({
      error: "Invalid JSON request body.",
    });
  }

  if (err?.code === "23505") {
    return res.status(409).json({
      error: "A record with this unique value already exists.",
    });
  }

  if (err?.code === "22P02") {
    return res.status(400).json({
      error: "Invalid identifier format.",
    });
  }

  const statusCode = err?.statusCode || 500;
  const message =
    statusCode >= 500
      ? "Internal server error"
      : err?.message || "Request failed";

  return res.status(statusCode).json({
    error: message,
  });
};

export { createHttpError, notFoundHandler, errorHandler };
