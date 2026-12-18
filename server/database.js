import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import mysql from "mysql";

dotenv.config({
  path: fileURLToPath(new URL("./.env", import.meta.url)),
});

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "cicc",
  connectionLimit: 10,
  charset: "utf8mb4",
});

export function query(sql, values = []) {
  return new Promise((resolve, reject) => {
    pool.query(sql, values, (error, results) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(results);
    });
  });
}
