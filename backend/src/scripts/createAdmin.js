import bcrypt from "bcrypt";
import { closeDatabasePool, pool } from "../config/database.js";
import env from "../config/env.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const getSaltRounds = () => {
  const parsed = env.bcryptSaltRounds;
  if (Number.isInteger(parsed) && parsed >= 10 && parsed <= 14) {
    return parsed;
  }
  return 12;
};

const run = async () => {
  if (!pool) {
    throw new Error("Database is not configured. Set DATABASE_URL or PG* variables.");
  }

  const fullName = (process.env.ADMIN_FULL_NAME || "").trim();
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";
  const allowPromote = process.argv.includes("--promote");

  if (!email || !EMAIL_REGEX.test(email) || email.length > 255) {
    throw new Error("ADMIN_EMAIL must be a valid email address.");
  }

  const existing = await pool.query(
    "SELECT id, role, is_active FROM users WHERE LOWER(email) = $1",
    [email]
  );

  if (existing.rowCount > 0) {
    const user = existing.rows[0];
    if (user.role === "ADMIN") {
      if (!user.is_active) {
        await pool.query("UPDATE users SET is_active = TRUE WHERE id = $1", [
          user.id,
        ]);
        await pool.query(
          `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details)
           VALUES (NULL, 'ADMIN_REACTIVATED', 'USER', $1, $2::jsonb)`,
          [user.id, JSON.stringify({ email, source: "createAdminScript" })]
        );
        console.log(`Existing admin account reactivated: ${email}`);
        return;
      }
      console.log(`Admin account already exists: ${email}`);
      return;
    }

    if (!allowPromote) {
      throw new Error(
        `Account ${email} already exists with role ${user.role}. Re-run with --promote to elevate it to ADMIN.`
      );
    }

    await pool.query(
      "UPDATE users SET role = 'ADMIN', is_active = TRUE WHERE id = $1",
      [user.id]
    );
    await pool.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details)
       VALUES (NULL, 'ADMIN_PROMOTED', 'USER', $1, $2::jsonb)`,
      [
        user.id,
        JSON.stringify({
          email,
          previousRole: user.role,
          source: "createAdminScript",
        }),
      ]
    );
    console.log(`Existing account promoted to ADMIN: ${email}`);
    return;
  }

  if (fullName.length < 2 || fullName.length > 120) {
    throw new Error("ADMIN_FULL_NAME must be between 2 and 120 characters.");
  }
  if (password.length < 12) {
    throw new Error("ADMIN_PASSWORD must be at least 12 characters.");
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("ADMIN_PASSWORD must not exceed 72 bytes.");
  }

  const passwordHash = await bcrypt.hash(password, getSaltRounds());
  const inserted = await pool.query(
    `INSERT INTO users (full_name, email, password_hash, role, is_active)
     VALUES ($1, $2, $3, 'ADMIN', TRUE)
     RETURNING id, email, role`,
    [fullName, email, passwordHash]
  );

  const created = inserted.rows[0];
  await pool.query(
    `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details)
     VALUES (NULL, 'ADMIN_PROVISIONED', 'USER', $1, $2::jsonb)`,
    [created.id, JSON.stringify({ email: created.email, source: "createAdminScript" })]
  );

  console.log(`Admin account created successfully: ${created.email} (id: ${created.id})`);
};

try {
  await run();
} catch (error) {
  console.error(`Admin provisioning failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await closeDatabasePool();
}
