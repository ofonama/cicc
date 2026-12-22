import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { mkdirSync, unlink } from "node:fs";
import { readdir } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { v4 as uuidv4 } from "uuid";
import multer from "multer";
import sharp from "sharp";
import webpush from "web-push";
import { Server } from "socket.io";
import { query } from "./database.js";
import { sendSermonEmail, sendSubscriberWelcomeEmail } from "./email.js";
import { cleanupExpiredMedia } from "./media-retention.js";

const app = express();
const port = Number(process.env.PORT || 3700);
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: true,
    credentials: true,
  },
});
const loginAttempts = new Map();
const uploadDirectory =
  process.env.MEDIA_UPLOAD_DIR ||
  join(dirname(fileURLToPath(import.meta.url)), "uploads");
const galleryDirectory = join(uploadDirectory, "gallery");
const maxMediaSize = 700 * 1024 * 1024;
const maxThumbnailSize = 10 * 1024 * 1024;
const mediaCleanupInterval = 24 * 60 * 60 * 1000;
const pushConfigured = Boolean(
  process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY,
);
const allowedMediaTypes = {
  ".flac": ["audio/flac", "audio/x-flac"],
  ".m4a": ["audio/mp4", "audio/x-m4a", "audio/m4a"],
  ".mov": ["video/quicktime"],
  ".mp3": ["audio/mpeg", "audio/mp3"],
  ".mp4": ["video/mp4"],
  ".ogg": ["audio/ogg", "video/ogg", "application/ogg"],
  ".ogv": ["video/ogg", "application/ogg"],
  ".wav": ["audio/wav", "audio/x-wav", "audio/wave"],
  ".webm": ["video/webm", "audio/webm"],
};

mkdirSync(uploadDirectory, { recursive: true });
mkdirSync(galleryDirectory, { recursive: true });

if (pushConfigured) {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT ||
      `mailto:${process.env.OWNER_EMAIL || "admin@example.com"}`,
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY,
  );
}

const mediaUpload = multer({
  storage: multer.diskStorage({
    destination: uploadDirectory,
    filename: (req, file, callback) => {
      const uploadId = req.body?.uploadId;
      if (typeof uploadId !== "string" || !/^[\da-f-]{36}$/i.test(uploadId)) {
        callback(
          new HttpError(
            400,
            "The media upload could not be identified. Please try again.",
          ),
        );
        return;
      }
      const filename =
        file.fieldname === "thumbnail"
          ? `${uploadId}.jpg`
          : `${uploadId}${extname(file.originalname).toLowerCase()}`;
      callback(null, filename);
    },
  }),
  limits: { fileSize: maxMediaSize, files: 2, fields: 2 },
  fileFilter: (req, file, callback) => {
    const extension = extname(file.originalname).toLowerCase();
    if (file.fieldname === "thumbnail") {
      if (
        extension === ".jpg" &&
        file.mimetype.toLowerCase() === "image/jpeg"
      ) {
        callback(null, true);
        return;
      }
      callback(
        new HttpError(400, "The sermon thumbnail must be a JPEG image."),
      );
      return;
    }
    if (file.fieldname !== "media") {
      callback(new HttpError(400, "Unexpected file field in sermon upload."));
      return;
    }
    const validTypes = allowedMediaTypes[extension];
    if (
      !validTypes ||
      (!validTypes.includes(file.mimetype.toLowerCase()) &&
        file.mimetype.toLowerCase() !== "application/octet-stream")
    ) {
      callback(
        new HttpError(
          400,
          "Choose a supported video or audio file (MP4, WebM, OGG, MOV, MP3, M4A, WAV, or FLAC).",
        ),
      );
      return;
    }
    callback(null, true);
  },
});

const galleryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, callback) => {
    const allowedGalleryTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/webp",
      "image/gif",
    ];
    if (allowedGalleryTypes.includes(file.mimetype.toLowerCase())) {
      callback(null, true);
      return;
    }
    callback(new HttpError(400, "Choose a JPG, PNG, WebP, or GIF image."));
  },
});

app.use(express.json({ limit: "1mb" }));
app.use(cors());
app.use(express.urlencoded({ extended: true }));
app.use(
  "/uploads",
  express.static(uploadDirectory, { fallthrough: false, index: false }),
);

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function toDataUri(mimeType, buffer) {
  return `data:${mimeType};base64,${buffer.toString("base64")}`;
}

async function ensureUploadsTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS uploads (
      id VARCHAR(255) NOT NULL PRIMARY KEY,
      file_name VARCHAR(255) NOT NULL,
      mime_type VARCHAR(100) NOT NULL,
      file_data LONGBLOB NOT NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
    )
  `);
}

async function resizeGalleryImage(file) {
  const mimeType = file.mimetype.toLowerCase();
  const targetMime = mimeType.includes("png")
    ? "image/png"
    : mimeType.includes("webp")
      ? "image/webp"
      : "image/jpeg";

  const image = sharp(file.buffer).rotate();
  const metadata = await image.metadata();
  const maxDimension = 1600;
  const resized = image.resize({
    width: Math.min(metadata.width || maxDimension, maxDimension),
    height: Math.min(metadata.height || maxDimension, maxDimension),
    fit: "inside",
    withoutEnlargement: true,
  });

  let compressed;
  if (targetMime === "image/png") {
    compressed = await resized
      .png({ quality: 82, compressionLevel: 8 })
      .toBuffer();
  } else if (targetMime === "image/webp") {
    compressed = await resized.webp({ quality: 82 }).toBuffer();
  } else {
    compressed = await resized.jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  }

  return { mimeType: targetMime, fileBuffer: compressed };
}

function validateEmail(email) {
  return (
    typeof email === "string" &&
    email.length <= 255 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}

function requireOwner(req, res, next) {
  const authorization = req.get("authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : "";
  if (!token || !process.env.JWT_SECRET) {
    res.status(401).json({ error: "Please sign in to access sermon updates." });
    return;
  }

  try {
    req.owner = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res
      .status(401)
      .json({ error: "Your session has expired. Please sign in again." });
  }
}

function getErrorCode(error) {
  if (typeof error?.code === "string") return error.code;
  if (!Array.isArray(error?.errors)) return null;
  for (const nestedError of error.errors) {
    const code = getErrorCode(nestedError);
    if (code) return code;
  }
  return null;
}

function getDatabaseErrorMessage(error) {
  switch (getErrorCode(error)) {
    case "ER_BAD_FIELD_ERROR":
      return "The cicc_owners table is missing a required column. Confirm it includes id, name, email, password, and created_at.";
    case "ER_NO_SUCH_TABLE":
      return "The owner table is missing. Create cicc.cicc_owners using the schema in README.md, then run npm run setup:owner.";
    case "ER_BAD_DB_ERROR":
      return "The cicc database was not found. Create it and the required tables, then restart the API.";
    case "ER_ACCESS_DENIED_ERROR":
      return "The API could not log in to MySQL. Check DB_USER and DB_PASSWORD in server/.env.";
    case "ECONNREFUSED":
    case "ETIMEDOUT":
      return "The API could not connect to MySQL. Confirm the database server is running and DB_HOST and DB_PORT are correct.";
    default:
      return "The request could not be completed. Check the server logs for details.";
  }
}

function getEmailConnectionCode(error) {
  if (typeof error?.code === "string") return error.code;
  if (typeof error?.cause?.code === "string") return error.cause.code;
  return null;
}

function isEmailConnectionError(error) {
  return (
    [
      "ECONNECTION",
      "ECONNREFUSED",
      "ECONNRESET",
      "ETIMEDOUT",
      "ESOCKET",
      "EHOSTUNREACH",
      "ENETUNREACH",
      "ENOTFOUND",
      "EAI_AGAIN",
      "UND_ERR_CONNECT_TIMEOUT",
      "UND_ERR_SOCKET",
    ].includes(getEmailConnectionCode(error)) || error?.name === "TimeoutError"
  );
}

function getEmailDeliveryError(error) {
  const code = error?.code;
  const responseCode = Number(error?.responseCode);

  if (["EEMAILCONFIG", "ERESENDCONFIG"].includes(code)) return error.message;
  if (code === "ERESEND" && [401, 403].includes(responseCode)) {
    return "Resend API authentication failed. Check RESEND_API_KEY.";
  }
  if (code === "ERESEND" && responseCode === 422) {
    return "Resend rejected the sender or recipient. Set EMAIL_FROM to a verified sender and confirm the recipient address.";
  }
  if (code === "EAUTH" || responseCode === 535) {
    return "Email provider authentication failed. Check SMTP_USER and SMTP_PASSWORD; Gmail requires an App Password.";
  }
  if (isEmailConnectionError(error)) {
    if (process.env.EMAIL_PROVIDER?.trim().toLowerCase() === "resend") {
      return "Could not connect to Resend over HTTPS. Check internet access and outbound access on port 443.";
    }
    return "Could not connect to the email provider. Check SMTP_HOST, SMTP_PORT, SMTP_SECURE, and your network.";
  }
  if ([550, 553].includes(responseCode)) {
    return "The email provider rejected the sender or recipient. Check EMAIL_FROM and confirm the recipient address is valid.";
  }
  if (code === "ERESEND") {
    return "Resend could not deliver the message. Check the server logs and Resend dashboard.";
  }
  return "The email provider rejected the message. Check the SMTP configuration and server logs.";
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function sendSermonEmailWithRetry(subscriber, sermon) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await sendSermonEmail({ ...subscriber, sermon });
      return;
    } catch (error) {
      if (!isEmailConnectionError(error) || attempt === 1) throw error;
      console.warn("Temporary email connection failure; retrying once:", {
        code: getEmailConnectionCode(error),
        command: error.command || null,
      });
      await wait(1000);
    }
  }
}

function validateSermon(title, url) {
  if (
    typeof title !== "string" ||
    !title.trim() ||
    title.trim().length > 1000
  ) {
    throw new HttpError(
      400,
      "Please enter a sermon title (up to 1,000 characters).",
    );
  }
  if (typeof url !== "string" || url.length > 20000) {
    throw new HttpError(400, "Please enter a valid sermon URL.");
  }
  try {
    const parsedUrl = new URL(url, "http://localhost");
    const isLocalMedia = url.startsWith("/uploads/");
    if (isLocalMedia && parsedUrl.pathname !== url) {
      throw new Error("Invalid media URL.");
    }
    if (!isLocalMedia && !["http:", "https:"].includes(parsedUrl.protocol)) {
      throw new Error("Unsupported protocol.");
    }
    if (
      isLocalMedia &&
      !Object.keys(allowedMediaTypes).includes(extname(url).toLowerCase())
    ) {
      throw new Error("Unsupported media type.");
    }
  } catch {
    throw new HttpError(
      400,
      "Please enter a valid sermon URL or upload a supported media file.",
    );
  }
  return title.trim();
}

function removeUploadedFile(file) {
  if (!file) return;
  unlink(file.path, (error) => {
    if (error && error.code !== "ENOENT") {
      console.error(
        "Could not remove rejected sermon upload:",
        error.code || "UNKNOWN",
      );
    }
  });
}

function removeUploadedFiles(files) {
  for (const file of Object.values(files || {}).flat()) {
    removeUploadedFile(file);
  }
}

function getUploadedSermonPaths(url) {
  const match =
    /^\/uploads\/([\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12})\.(flac|m4a|mov|mp3|mp4|ogg|ogv|wav|webm)$/i.exec(
      url,
    );
  if (!match) return [];
  return [
    join(uploadDirectory, `${match[1]}.${match[2]}`),
    join(uploadDirectory, `${match[1]}.jpg`),
  ];
}

async function notifySubscribers(sermon) {
  const subscribers = await query("SELECT name, email FROM cicc_users");
  const pushSubscriptions = pushConfigured
    ? await query(
        "SELECT endpoint, p256dh, auth, endpoint_hash FROM cicc_push_subscriptions",
      )
    : [];
  const deliveries = await Promise.allSettled(
    subscribers.map((subscriber) =>
      sendSermonEmailWithRetry(subscriber, sermon),
    ),
  );
  const sent = deliveries.filter(
    (delivery) => delivery.status === "fulfilled",
  ).length;
  const failedDeliveries = deliveries.filter(
    (delivery) => delivery.status === "rejected",
  );
  const failuresByMessage = new Map();
  for (const delivery of failedDeliveries) {
    const error = delivery.reason;
    const message = getEmailDeliveryError(error);
    failuresByMessage.set(message, (failuresByMessage.get(message) || 0) + 1);
    console.error("Sermon email delivery failed:", {
      code: getEmailConnectionCode(error) || error?.code || "UNKNOWN",
      responseCode: error?.responseCode || null,
      command: error?.command || null,
    });
  }

  const pushDeliveries = await Promise.allSettled(
    pushSubscriptions.map(async (subscription) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          JSON.stringify({
            title: "A new sermon is available",
            body: sermon.title,
            url: "/#sermons",
            sermonId: sermon.id,
          }),
        );
      } catch (error) {
        if ([404, 410].includes(error.statusCode)) {
          await query(
            "DELETE FROM cicc_push_subscriptions WHERE endpoint_hash = ?",
            [subscription.endpoint_hash],
          );
        }
        throw error;
      }
    }),
  );
  const pushFailed = pushDeliveries.filter(
    (delivery) => delivery.status === "rejected",
  );
  for (const delivery of pushFailed) {
    console.error("Sermon push notification failed:", {
      statusCode: delivery.reason?.statusCode || null,
    });
  }

  return {
    attempted: deliveries.length,
    sent,
    failed: failedDeliveries.length,
    pushAttempted: pushDeliveries.length,
    pushSent: pushDeliveries.length - pushFailed.length,
    pushFailed: pushFailed.length,
    failures: [...failuresByMessage].map(([message, count]) => ({
      message,
      count,
    })),
  };
}

async function publishSermon(req, res, next) {
  let title;
  let inserted = false;
  const mediaFile = req.files?.media?.[0];
  const thumbnailFile = req.files?.thumbnail?.[0];
  const url = mediaFile ? `/uploads/${mediaFile.filename}` : req.body?.url;
  try {
    if (thumbnailFile && thumbnailFile.size > maxThumbnailSize) {
      throw new HttpError(
        413,
        "The thumbnail is too large. Maximum thumbnail size is 10 MB.",
      );
    }
    title = validateSermon(req.body?.title, url);
    const sermon = {
      id: uuidv4(),
      created_at: new Date(),
      title,
      url,
    };
    await query(
      "INSERT INTO cicc_sermons (id, title, `URL`) VALUES (?, ?, ?)",
      [sermon.id, sermon.title, sermon.url],
    );
    inserted = true;
    const [sermonDates] = await query(
      `SELECT created_at, DATE_ADD(created_at, INTERVAL 6 MONTH) AS expires_at
       FROM cicc_sermons
       WHERE id = ?
       LIMIT 1`,
      [sermon.id],
    );
    if (sermonDates) {
      sermon.created_at = sermonDates.created_at;
      sermon.expires_at = sermonDates.expires_at;
    }
    const notificationUrl = sermon.url.startsWith("/uploads/")
      ? new URL(sermon.url, process.env.SITE_URL || "http://localhost:5173")
          .href
      : sermon.url;
    const notification = await notifySubscribers({
      ...sermon,
      url: notificationUrl,
    });
    io.emit("sermon:updated", { sermon });
    res
      .status(notification.failed || notification.pushFailed ? 207 : 201)
      .json({ sermon, notification });
  } catch (error) {
    if (!inserted) removeUploadedFiles(req.files);
    next(error);
  }
}

app.get("/", (req, res) => {
  res.send("Christ In-you Christian Centre API");
});

app.get("/api/sermons", async (req, res, next) => {
  try {
    const sermons = await query(
      "SELECT id, created_at, DATE_ADD(created_at, INTERVAL 6 MONTH) AS expires_at, title, `URL` AS url FROM cicc_sermons ORDER BY created_at DESC",
    );
    res.json({ sermons });
  } catch (error) {
    next(error);
  }
});

app.get("/api/gallery", async (_req, res, next) => {
  try {
    const rows = await query(
      "SELECT id, file_name, mime_type, file_data FROM uploads ORDER BY created_at DESC",
    );

    res.json({
      gallery: rows.map((row) => ({
        id: row.id,
        name: row.file_name,
        src: toDataUri(row.mime_type, row.file_data),
      })),
    });
  } catch (error) {
    next(error);
  }
});

app.post(
  "/api/gallery",
  requireOwner,
  galleryUpload.array("images", 10),
  async (req, res, next) => {
    const uploaded = req.files || [];
    if (!uploaded.length) {
      next(
        new HttpError(400, "Choose one or more JPG, PNG, WebP, or GIF files."),
      );
      return;
    }

    try {
      const gallery = await Promise.all(
        uploaded.map(async (file) => {
          const { mimeType, fileBuffer } = await resizeGalleryImage(file);
          const id = uuidv4();
          await query(
            "INSERT INTO uploads (id, file_name, mime_type, file_data) VALUES (?, ?, ?, ?)",
            [id, file.originalname || "gallery-image", mimeType, fileBuffer],
          );
          return {
            id,
            name: file.originalname || "gallery-image",
            src: toDataUri(mimeType, fileBuffer),
          };
        }),
      );

      io.emit("gallery:updated", { updated: true });
      res.status(201).json({ gallery });
    } catch (error) {
      next(error);
    }
  },
);

app.delete("/api/gallery/:id", requireOwner, async (req, res, next) => {
  const id = req.params.id;

  try {
    const matches = await query("SELECT id FROM uploads WHERE id = ? LIMIT 1", [
      id,
    ]);
    if (!matches.length) {
      next(new HttpError(404, "That gallery image could not be found."));
      return;
    }

    await query("DELETE FROM uploads WHERE id = ?", [id]);
    io.emit("gallery:updated", { removedId: id });
    res.json({ message: "Image deleted.", deleted: true });
  } catch (error) {
    next(error);
  }
});

app.get("/api/push/public-key", (req, res, next) => {
  if (!pushConfigured) {
    next(
      new HttpError(
        503,
        "Browser notifications are not configured on this server.",
      ),
    );
    return;
  }
  res.json({ publicKey: process.env.VAPID_PUBLIC_KEY });
});

app.post("/api/push/subscriptions", async (req, res, next) => {
  const email = req.body?.email;
  const subscription = req.body?.subscription;
  if (!pushConfigured) {
    next(
      new HttpError(
        503,
        "Browser notifications are not configured on this server.",
      ),
    );
    return;
  }
  if (!validateEmail(email)) {
    next(new HttpError(400, "Please enter a valid subscriber email address."));
    return;
  }
  if (
    typeof subscription?.endpoint !== "string" ||
    typeof subscription?.keys?.p256dh !== "string" ||
    typeof subscription?.keys?.auth !== "string"
  ) {
    next(
      new HttpError(400, "The browser notification subscription is invalid."),
    );
    return;
  }

  try {
    const subscribers = await query(
      "SELECT id FROM cicc_users WHERE email = ? LIMIT 1",
      [email.trim().toLowerCase()],
    );
    if (!subscribers.length) {
      next(
        new HttpError(
          403,
          "Subscribe by email before enabling device notifications.",
        ),
      );
      return;
    }
    const endpointUrl = new URL(subscription.endpoint);
    if (endpointUrl.protocol !== "https:") {
      next(new HttpError(400, "The browser notification endpoint is invalid."));
      return;
    }
    const endpointHash = createHash("sha256")
      .update(subscription.endpoint)
      .digest("hex");
    await query(
      `INSERT INTO cicc_push_subscriptions
        (id, subscriber_email, endpoint, endpoint_hash, p256dh, auth)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         subscriber_email = VALUES(subscriber_email),
         endpoint = VALUES(endpoint),
         p256dh = VALUES(p256dh),
         auth = VALUES(auth)`,
      [
        uuidv4(),
        email.trim().toLowerCase(),
        subscription.endpoint,
        endpointHash,
        subscription.keys.p256dh,
        subscription.keys.auth,
      ],
    );
    res.status(201).json({ message: "Device notifications are enabled." });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/sermons/:id", requireOwner, async (req, res, next) => {
  try {
    const sermons = await query(
      "SELECT id, `URL` AS url FROM cicc_sermons WHERE id = ? LIMIT 1",
      [req.params.id],
    );
    const sermon = sermons[0];
    if (!sermon) {
      next(new HttpError(404, "That sermon could not be found."));
      return;
    }

    await query("DELETE FROM cicc_sermons WHERE id = ?", [req.params.id]);

    const cleanupResults = await Promise.all(
      getUploadedSermonPaths(sermon.url).map(
        (path) =>
          new Promise((resolve) => {
            unlink(path, (error) => {
              resolve(error?.code === "ENOENT" ? null : error || null);
            });
          }),
      ),
    );
    const cleanupFailures = cleanupResults.filter(Boolean);
    if (cleanupFailures.length) {
      console.error("Could not remove deleted sermon files:", {
        codes: cleanupFailures.map((error) => error.code || "UNKNOWN"),
      });
    }

    io.emit("sermon:updated", { sermonId: req.params.id, removed: true });
    res.json({
      message: "Sermon deleted.",
      filesRemoved: cleanupFailures.length === 0,
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/subscribe", async (req, res, next) => {
  const { name, email } = req.body || {};
  if (typeof name !== "string" || !name.trim() || name.trim().length > 100) {
    next(new HttpError(400, "Please enter your name (up to 100 characters)."));
    return;
  }
  if (!validateEmail(email)) {
    next(new HttpError(400, "Please enter a valid email address."));
    return;
  }

  try {
    await query("INSERT INTO cicc_users (id, name, email) VALUES (?, ?, ?)", [
      uuidv4(),
      name.trim(),
      email.trim().toLowerCase(),
    ]);
    await sendSubscriberWelcomeEmail({
      name: name.trim(),
      email: email.trim().toLowerCase(),
    });
    res.status(201).json({
      message:
        "You’re subscribed! Please check your inbox for a welcome email.",
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      res.json({
        message: "That email is already subscribed to sermon updates.",
      });
      return;
    }
    next(error);
  }
});

app.post("/api/owner/login", async (req, res, next) => {
  const { email, password } = req.body || {};
  if (
    !validateEmail(email) ||
    typeof password !== "string" ||
    !/^\d{8}$/.test(password)
  ) {
    next(new HttpError(400, "Enter the owner email and the 8-digit password."));
    return;
  }

  const clientIp = req.ip;
  const attempts = loginAttempts.get(clientIp);
  if (attempts && attempts.expiresAt > Date.now() && attempts.count >= 10) {
    next(
      new HttpError(
        429,
        "Too many sign-in attempts. Please wait 15 minutes and try again.",
      ),
    );
    return;
  }
  if (!process.env.JWT_SECRET) {
    next(
      new HttpError(
        500,
        "JWT_SECRET is missing from server/.env. Configure it and restart the API.",
      ),
    );
    return;
  }

  try {
    const owners = await query(
      "SELECT id, name, email, password FROM cicc_owners WHERE email = ? LIMIT 1",
      [email.trim().toLowerCase()],
    );
    const owner = owners[0];
    const passwordMatches =
      owner && (await bcrypt.compare(password, owner.password));
    if (!passwordMatches) {
      const current =
        attempts && attempts.expiresAt > Date.now()
          ? attempts
          : { count: 0, expiresAt: Date.now() + 15 * 60 * 1000 };
      current.count += 1;
      loginAttempts.set(clientIp, current);
      next(new HttpError(401, "The email or password is incorrect."));
      return;
    }
    loginAttempts.delete(clientIp);
    const token = jwt.sign(
      { id: owner.id, email: owner.email, name: owner.name },
      process.env.JWT_SECRET,
      { expiresIn: "4h" },
    );
    res.json({ token, owner: { name: owner.name, email: owner.email } });
  } catch (error) {
    next(error);
  }
});

app.post("/api/sermons", requireOwner, publishSermon);
app.post(
  "/api/sermons/upload",
  requireOwner,
  mediaUpload.fields([
    { name: "media", maxCount: 1 },
    { name: "thumbnail", maxCount: 1 },
  ]),
  (req, res, next) => {
    if (!req.files?.media?.[0]) {
      removeUploadedFiles(req.files);
      next(new HttpError(400, "Choose a video or audio file to upload."));
      return;
    }
    if (!req.files.thumbnail?.[0]) {
      removeUploadedFiles(req.files);
      next(
        new HttpError(
          400,
          "A JPEG thumbnail is required. Choose a custom image or wait for the video preview to be generated.",
        ),
      );
      return;
    }
    publishSermon(req, res, next);
  },
);

app.use((error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  if (error instanceof multer.MulterError) {
    const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    const message =
      error.code === "LIMIT_FILE_SIZE"
        ? "The media file is too large. Maximum upload size is 700 MB."
        : "The media upload could not be processed. Choose one supported media file and try again.";
    res.status(status).json({ error: message });
    return;
  }
  console.error("API request failed:", error);
  res.status(500).json({ error: getDatabaseErrorMessage(error) });
});

function scheduleMediaCleanup() {
  const runCleanup = async () => {
    try {
      const { removedSermons, removedGalleryImages } =
        await cleanupExpiredMedia({ query, uploadDirectory });
      if (removedSermons) {
        io.emit("sermon:updated", { removed: true });
      }
      if (removedGalleryImages) {
        io.emit("gallery:updated", { updated: true });
      }
      if (removedSermons || removedGalleryImages) {
        console.log("Expired media removed:", {
          sermons: removedSermons,
          galleryImages: removedGalleryImages,
        });
      }
    } catch (error) {
      console.error("Automatic media cleanup failed:", error);
    }
    const timer = setTimeout(runCleanup, mediaCleanupInterval);
    timer.unref();
  };

  void runCleanup();
}

async function startServer() {
  try {
    await ensureUploadsTable();
    await new Promise((resolve, reject) => {
      httpServer.once("error", reject);
      httpServer.listen(port, () => {
        httpServer.off("error", reject);
        resolve();
      });
    });
    console.log(`Server started on http://localhost:${port}`);
    scheduleMediaCleanup();
  } catch (error) {
    const message =
      error?.code === "EADDRINUSE"
        ? `Port ${port} is already in use. Stop the other server or set PORT to a free port.`
        : getDatabaseErrorMessage(error);
    console.error("Failed to start server:", message, error);
    process.exitCode = 1;
  }
}

startServer();
