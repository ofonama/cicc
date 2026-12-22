import { unlink } from "node:fs/promises";
import { join } from "node:path";

const sermonUploadPattern =
  /^\/uploads\/([\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12})\.(flac|m4a|mov|mp3|mp4|ogg|ogv|wav|webm)$/i;

function getUploadedSermonPaths(url, uploadDirectory) {
  const match = sermonUploadPattern.exec(url);
  if (!match) return [];
  return [
    join(uploadDirectory, `${match[1]}.${match[2]}`),
    join(uploadDirectory, `${match[1]}.jpg`),
  ];
}

async function removeSermonFiles(sermon, uploadDirectory) {
  const errors = [];
  await Promise.all(
    getUploadedSermonPaths(sermon.url, uploadDirectory).map(async (path) => {
      try {
        await unlink(path);
      } catch (error) {
        if (error.code !== "ENOENT") errors.push(error);
      }
    }),
  );
  return errors;
}

export async function cleanupExpiredMedia({ query, uploadDirectory }) {
  const expiredSermons = await query(`
    SELECT id, \`URL\` AS url
    FROM cicc_sermons
    WHERE DATE_ADD(created_at, INTERVAL 6 MONTH) <= CURRENT_TIMESTAMP(6)
  `);
  const sermonIds = [];

  for (const sermon of expiredSermons) {
    const errors = await removeSermonFiles(sermon, uploadDirectory);
    if (errors.length) {
      console.error("Could not remove expired sermon files:", {
        sermonId: sermon.id,
        codes: errors.map((error) => error.code || "UNKNOWN"),
      });
      continue;
    }
    sermonIds.push(sermon.id);
  }

  let removedSermons = 0;
  if (sermonIds.length) {
    const placeholders = sermonIds.map(() => "?").join(", ");
    const result = await query(
      `DELETE FROM cicc_sermons WHERE id IN (${placeholders})`,
      sermonIds,
    );
    removedSermons = result.affectedRows;
  }

  const galleryResult = await query(`
    DELETE FROM uploads
    WHERE DATE_ADD(created_at, INTERVAL 6 MONTH) <= CURRENT_TIMESTAMP(6)
  `);

  return {
    removedSermons,
    removedGalleryImages: galleryResult.affectedRows,
  };
}
