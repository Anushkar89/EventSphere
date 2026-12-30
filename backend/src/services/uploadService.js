import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import env from "../config/env.js";
import { createHttpError } from "../middleware/errorHandler.js";

const MAX_POSTER_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["image/gif", ".gif"],
]);
const SUPABASE_KEY_PREFIX = "supabase:";
const SAFE_FILENAME_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif)$/i;

const isSupabaseStorageConfigured = () =>
  Boolean(env.supabaseUrl && env.supabaseServiceRoleKey && env.supabaseStorageBucket);

const getStorageStatus = () => ({
  provider: isSupabaseStorageConfigured() ? "supabase" : "local",
  bucket: isSupabaseStorageConfigured() ? env.supabaseStorageBucket : null,
});

const buildSupabaseObjectUrl = (filename) =>
  `${env.supabaseUrl}/storage/v1/object/${encodeURIComponent(env.supabaseStorageBucket)}/${encodeURIComponent(filename)}`;

const buildSupabasePublicUrl = (filename) =>
  `${env.supabaseUrl}/storage/v1/object/public/${encodeURIComponent(env.supabaseStorageBucket)}/${encodeURIComponent(filename)}`;

const getSupabaseHeaders = (extraHeaders = {}) => {
  const headers = {
    apikey: env.supabaseServiceRoleKey,
    ...extraHeaders,
  };
  if (!env.supabaseServiceRoleKey.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${env.supabaseServiceRoleKey}`;
  }
  return headers;
};

const getPostersDir = () => {
  const baseDir = env.uploadsDir
    ? path.resolve(env.uploadsDir)
    : path.resolve(process.cwd(), "uploads");
  const postersDir = path.join(baseDir, "posters");
  if (!fs.existsSync(postersDir)) {
    fs.mkdirSync(postersDir, { recursive: true });
  }
  return postersDir;
};

const detectImageType = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", ext: ".jpg" };
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { mime: "image/png", ext: ".png" };
  }
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38
  ) {
    return { mime: "image/gif", ext: ".gif" };
  }
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mime: "image/webp", ext: ".webp" };
  }
  return null;
};

const posterUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_POSTER_BYTES,
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(
        createHttpError(
          400,
          "Only JPEG, PNG, WebP, and GIF images are allowed."
        )
      );
      return;
    }
    cb(null, true);
  },
}).single("poster");

const handlePosterUpload = (req, res, next) => {
  posterUploadMiddleware(req, res, (err) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      next(createHttpError(400, "Poster image must not exceed 5 MB."));
      return;
    }
    next(err);
  });
};

const savePosterFile = async (file) => {
  if (!file || !file.buffer) {
    throw createHttpError(400, "Please attach an image file in the poster field.");
  }
  const detected = detectImageType(file.buffer);
  if (!detected) {
    throw createHttpError(
      400,
      "Uploaded file is not a valid JPEG, PNG, WebP, or GIF image."
    );
  }
  const filename = `${crypto.randomUUID()}${detected.ext}`;

  if (isSupabaseStorageConfigured()) {
    let response;
    try {
      response = await fetch(buildSupabaseObjectUrl(filename), {
        method: "POST",
        headers: getSupabaseHeaders({
          "Content-Type": detected.mime,
          "x-upsert": "true",
        }),
        body: file.buffer,
      });
    } catch {
      throw createHttpError(502, "Unable to reach poster storage service.");
    }

    if (!response.ok) {
      throw createHttpError(502, "Failed to upload poster to cloud storage.");
    }

    return {
      storageKey: `${SUPABASE_KEY_PREFIX}${filename}`,
      posterUrl: buildSupabasePublicUrl(filename),
    };
  }

  const fullPath = path.join(getPostersDir(), filename);
  fs.writeFileSync(fullPath, file.buffer);
  return {
    storageKey: filename,
    posterUrl: `/api/uploads/posters/${filename}`,
  };
};

const deletePosterFile = async (storageKey) => {
  if (!storageKey || typeof storageKey !== "string") {
    return;
  }

  if (storageKey.startsWith(SUPABASE_KEY_PREFIX)) {
    const filename = storageKey.slice(SUPABASE_KEY_PREFIX.length);
    if (!SAFE_FILENAME_REGEX.test(filename) || !isSupabaseStorageConfigured()) {
      return;
    }
    try {
      await fetch(buildSupabaseObjectUrl(filename), {
        method: "DELETE",
        headers: getSupabaseHeaders(),
      });
    } catch {
      return;
    }
    return;
  }

  if (!SAFE_FILENAME_REGEX.test(storageKey)) {
    return;
  }
  try {
    const fullPath = path.join(getPostersDir(), storageKey);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch {
    return;
  }
};

const resolvePosterPath = (filename) => {
  if (typeof filename !== "string" || !SAFE_FILENAME_REGEX.test(filename)) {
    throw createHttpError(400, "Invalid image filename.");
  }
  const fullPath = path.join(getPostersDir(), filename);
  if (!fs.existsSync(fullPath)) {
    throw createHttpError(404, "Image not found.");
  }
  const ext = path.extname(filename).toLowerCase();
  const mime =
    ext === ".jpg"
      ? "image/jpeg"
      : ext === ".png"
        ? "image/png"
        : ext === ".webp"
          ? "image/webp"
          : "image/gif";
  return { fullPath, mime };
};

export {
  handlePosterUpload,
  savePosterFile,
  deletePosterFile,
  resolvePosterPath,
  isSupabaseStorageConfigured,
  getStorageStatus,
};
