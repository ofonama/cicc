import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcrypt";
import dotenv from "dotenv";
import mysql from "mysql";
import { v4 as uuidv4 } from "uuid";
import {
  closeEmailTransporter,
  sendOwnerPasswordEmail,
} from "./email.js";

const serverDirectory = dirname(fileURLToPath(import.meta.url));
const envPath = join(serverDirectory, ".env");
dotenv.config({ path: envPath });

function updateEnvValue(key, value) {
  const contents = readFileSync(envPath, "utf8");
  const line = `${key}=${value}`;
  const expression = new RegExp(`^${key}=.*$`, "m");
  const updated = expression.test(contents)
    ? contents.replace(expression, line)
    : `${contents.trimEnd()}\n${line}\n`;
  writeFileSync(envPath, updated, { mode: 0o600 });
}

function query(connection, sql, values = []) {
  return new Promise((resolve, reject) => {
    connection.query(sql, values, (error, results) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(results);
    });
  });
}

async function setupOwner() {
  const { OWNER_NAME, OWNER_EMAIL } = process.env;
  if (!OWNER_NAME?.trim() || !OWNER_EMAIL) {
    throw new Error("Set OWNER_NAME and OWNER_EMAIL in server/.env before running setup:owner.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(OWNER_EMAIL) || OWNER_EMAIL.length > 255) {
    throw new Error("OWNER_EMAIL must be a valid email address no longer than 255 characters.");
  }

  const password = process.env.OWNER_PASSWORD || "12345678";
  if (!/^\d{8}$/.test(password)) {
    throw new Error("OWNER_PASSWORD must contain exactly 8 digits.");
  }
  if (!process.env.OWNER_PASSWORD) {
    updateEnvValue("OWNER_PASSWORD", password);
  }

  const connection = mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "cicc",
    charset: "utf8mb4",
  });

  try {
    await new Promise((resolve, reject) => {
      connection.connect((error) => error ? reject(error) : resolve());
    });
    const passwordColumn = await query(
      connection,
      "SHOW COLUMNS FROM cicc_owners LIKE 'password'",
    );
    if (!passwordColumn.length) {
      await query(
        connection,
        "ALTER TABLE cicc_owners ADD COLUMN password VARCHAR(255) NOT NULL",
      );
      console.log("Added the missing password column to cicc_owners.");
    }

    const email = OWNER_EMAIL.trim().toLowerCase();
    const owners = await query(
      connection,
      "SELECT id, name, email, password FROM cicc_owners WHERE email = ? LIMIT 1",
      [email],
    );

    if (owners.length) {
      if (!await bcrypt.compare(password, owners[0].password)) {
        throw new Error("This owner is already registered, but OWNER_PASSWORD does not match the stored password hash.");
      }
      await sendOwnerPasswordEmail({ name: owners[0].name, email, password });
      console.log(`Owner password email sent to ${email}.`);
      return;
    }

    const storedPassword = dotenv.parse(readFileSync(envPath, "utf8")).OWNER_PASSWORD;
    if (!storedPassword || !/^\d{8}$/.test(storedPassword)) {
      throw new Error("Could not read the configured 8-digit OWNER_PASSWORD from server/.env.");
    }

    const passwordHash = await bcrypt.hash(storedPassword, 12);
    await query(
      connection,
      "INSERT INTO cicc_owners (id, name, email, password) VALUES (?, ?, ?, ?)",
      [uuidv4(), OWNER_NAME.trim(), email, passwordHash],
    );
    await sendOwnerPasswordEmail({
      name: OWNER_NAME.trim(),
      email,
      password: storedPassword,
    });
    console.log(`Owner account created and password email sent to ${email}.`);
  } finally {
    closeEmailTransporter();
    connection.end();
  }
}

setupOwner().catch((error) => {
  console.error(`Owner setup failed: ${error.message}`);
  process.exitCode = 1;
});
