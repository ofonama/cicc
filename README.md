# Christ In-you Christian Centre

A React/Vite church website with a Node/Express API for sermons, email subscriptions, and a private owner posting area.

## Features

- Public sermon list linked to the online URL entered by the owner.
- Owner uploads for sermon audio/video, with files stored by the server and played directly on sermon cards.
- About, ministries, welfare, and contact/prayer pages.
- Subscriber records saved to `cicc.cicc_users`.
- An appreciation email for new subscribers and an email to subscribers whenever a sermon is posted.
- An owner-only login and sermon editor at `/owner`; visitors without a valid sign-in are redirected to `/owner/login`.
- An initial 8-digit owner password saved in `server/.env`, hashed in the owner table, and emailed through Nodemailer.
- Google Maps search and map embed for Mowe-Igbafor, Ogun State, Nigeria.

## Database

Create the `cicc` database and these tables before starting the API. The IDs are primary keys; subscriber and owner emails are unique.

```sql
CREATE DATABASE IF NOT EXISTS cicc;
USE cicc;

CREATE TABLE cicc_users (
  id VARCHAR(255) NOT NULL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
);

CREATE TABLE cicc_owners (
  id VARCHAR(255) NOT NULL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
);

CREATE TABLE cicc_sermons (
  id VARCHAR(255) NOT NULL PRIMARY KEY,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  title VARCHAR(1000) NOT NULL,
  URL VARCHAR(20000) NOT NULL
);

CREATE TABLE cicc_push_subscriptions (
  id VARCHAR(255) NOT NULL PRIMARY KEY,
  subscriber_email VARCHAR(255) NOT NULL,
  endpoint TEXT NOT NULL,
  endpoint_hash CHAR(64) NOT NULL UNIQUE,
  p256dh VARCHAR(255) NOT NULL,
  auth VARCHAR(255) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_cicc_push_subscriber
    FOREIGN KEY (subscriber_email) REFERENCES cicc_users(email)
    ON DELETE CASCADE
);
```

The owner `password` column stores a bcrypt hash, not the plain-text password.

## Configuration and start

1. Add the values from `server/.env.example` to `server/.env` (the project already has a `.env` containing `PORT=3700`).
2. Set the MySQL connection values, a long unique `JWT_SECRET`, `OWNER_NAME`, `OWNER_EMAIL`, and the public `SITE_URL` in `server/.env`. Email uses SMTP by default (`EMAIL_PROVIDER=smtp`): the example uses Gmail on port 465 with TLS, and Gmail requires a Google App Password for `SMTP_PASSWORD`. If the network blocks SMTP, set `EMAIL_PROVIDER=resend`, configure `RESEND_API_KEY`, and set `EMAIL_FROM` to a sender address verified with Resend. The API sends over HTTPS (port 443). `EMAIL_FROM` may include a display name, for example `Christ In-you <sermons@example.org>`.
   Generate VAPID keys with `npx web-push generate-vapid-keys` from `server`, then set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and a `VAPID_SUBJECT` contact address. Apply the `cicc_push_subscriptions` table schema above. Without these keys, on-site sermon toasts and email alerts continue to work, but browser push is disabled.
3. After the database and tables exist, run the one-time setup from the `server` directory:

   ```sh
   npm run setup:owner
   ```

   This checks for the `password` column and adds it to `cicc_owners` if it is missing. It then uses `OWNER_PASSWORD` (initially `12345678`), stores its bcrypt hash in `cicc_owners`, and emails the password to `OWNER_EMAIL`. Change `OWNER_PASSWORD` in `server/.env` before running setup if you want to choose a different initial password. After the owner account is created, changing the environment value alone does not change the database password hash.

If owner sign-in reports a database schema error, confirm `cicc_owners` has the columns shown above, then run `npm run setup:owner` from `server`.

4. Start the API from `server`:

   ```sh
   npm run dev-start
   ```

5. In another terminal, start the frontend from `client`:

   ```sh
   npm run dev
   ```

   Open the Vite URL shown in the terminal. The Vite development server proxies `/api` and `/uploads` requests to `http://localhost:3700`.

Visitors see an on-site toast when a new sermon is published. Email subscribers can also select “Also notify this device outside the website” and grant browser permission to receive push notifications while away; browser push requires HTTPS (except localhost) and the VAPID configuration above.

The owner may publish an external sermon URL or upload MP4, WebM, OGG, MOV, MP3, M4A, WAV, or FLAC media files (maximum 700 MB each). Video thumbnails are generated from the recording in the owner's browser; the owner may instead choose a JPEG cover image. Audio uploads require a JPEG cover image. Uploaded media and thumbnails are written to `server/uploads` by default; `MEDIA_UPLOAD_DIR` may be set to an absolute persistent storage path. Back up this directory with the database. In production, the web server/reverse proxy must allow request bodies up to at least 700 MB, route `/uploads/*` requests to the Express API, and store uploads on persistent storage.

The API checks for expired media when it starts and every 24 hours while running. Sermons at least six months old and their uploaded media and thumbnails are deleted; gallery images at least six months old are removed from the `uploads` table.

The hero image uses a sample Unsplash URL. Replace it where marked in `client/src/App.jsx`. The map points to the supplied Magboro town-level location; add the church's exact street address later for more precise directions. Page copy is starter content and should be updated with the church's confirmed history, service times, ministry details, and contact information.
# cicc
