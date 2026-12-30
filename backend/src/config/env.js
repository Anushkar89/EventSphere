import dotenv from "dotenv";

dotenv.config();

const parseOrigins = (value) => {
  if (!value) {
    return ["http://localhost:5173"];
  }
  return value
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);
};

const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number.parseInt(process.env.PORT || "5000", 10),
  corsOrigins: parseOrigins(process.env.CORS_ORIGIN),
  appBaseUrl: (process.env.APP_BASE_URL || "http://localhost:5173").replace(/\/$/, ""),
  databaseUrl: process.env.DATABASE_URL || "",
  pgHost: process.env.PGHOST || "",
  pgPort: Number.parseInt(process.env.PGPORT || "5432", 10),
  pgDatabase: process.env.PGDATABASE || "",
  pgUser: process.env.PGUSER || "",
  pgPassword: process.env.PGPASSWORD || "",
  pgSsl: process.env.PGSSL === "true",
  jwtSecret: process.env.JWT_SECRET || "",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "1d",
  bcryptSaltRounds: Number.parseInt(process.env.BCRYPT_SALT_ROUNDS || "12", 10),
  passEncryptionKey: process.env.PASS_ENCRYPTION_KEY || "",
  smtpHost: process.env.SMTP_HOST || "",
  smtpPort: Number.parseInt(process.env.SMTP_PORT || "587", 10),
  smtpSecure: process.env.SMTP_SECURE === "true",
  smtpUser: process.env.SMTP_USER || "",
  smtpPass: process.env.SMTP_PASS || "",
  smtpFrom: process.env.SMTP_FROM || "",
  uploadsDir: process.env.UPLOADS_DIR || "",
  supabaseUrl: (process.env.SUPABASE_URL || "").trim().replace(/\/$/, ""),
  supabaseServiceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim(),
  supabaseStorageBucket:
    (process.env.SUPABASE_STORAGE_BUCKET || "event-posters").trim() ||
    "event-posters",
};

export default env;
