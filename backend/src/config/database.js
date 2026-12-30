import pg from "pg";
import env from "./env.js";

const { Pool } = pg;

const hasDatabaseUrl = Boolean(env.databaseUrl);
const hasDiscretePgConfig = Boolean(
  env.pgHost && env.pgDatabase && env.pgUser && env.pgPassword
);

const isDatabaseConfigured = hasDatabaseUrl || hasDiscretePgConfig;

const buildPoolConfig = () => {
  const shouldUseSsl =
    env.pgSsl ||
    env.databaseUrl.includes("sslmode=require") ||
    env.databaseUrl.includes(".supabase.") ||
    env.pgHost.includes(".supabase.");
  const ssl = shouldUseSsl ? { rejectUnauthorized: false } : false;

  if (hasDatabaseUrl) {
    return {
      connectionString: env.databaseUrl,
      ssl,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    };
  }

  return {
    host: env.pgHost,
    port: env.pgPort,
    database: env.pgDatabase,
    user: env.pgUser,
    password: env.pgPassword,
    ssl,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  };
};

const pool = isDatabaseConfigured ? new Pool(buildPoolConfig()) : null;

const checkDatabaseConnection = async () => {
  if (!pool) {
    return {
      configured: false,
      connected: false,
      status: "not_configured",
    };
  }

  try {
    await pool.query("SELECT 1");
    return {
      configured: true,
      connected: true,
      status: "connected",
    };
  } catch {
    return {
      configured: true,
      connected: false,
      status: "unavailable",
    };
  }
};

const closeDatabasePool = async () => {
  if (pool) {
    await pool.end();
  }
};

export { pool, isDatabaseConfigured, checkDatabaseConnection, closeDatabasePool };
