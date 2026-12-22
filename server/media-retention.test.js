import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import test from "node:test";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cleanupExpiredMedia } from "./media-retention.js";

test("removes expired sermon media and gallery rows", async (t) => {
  const uploadDirectory = await mkdtemp(join(tmpdir(), "cicc-retention-"));
  t.after(() => rm(uploadDirectory, { recursive: true, force: true }));

  const localSermonId = "12345678-1234-1234-1234-123456789abc";
  const mediaPath = join(uploadDirectory, `${localSermonId}.mp4`);
  const thumbnailPath = join(uploadDirectory, `${localSermonId}.jpg`);
  await writeFile(mediaPath, "media");
  await writeFile(thumbnailPath, "thumbnail");

  const queries = [];
  const query = async (sql, values = []) => {
    queries.push({ sql, values });
    if (sql.includes("SELECT id")) {
      return [
        { id: localSermonId, url: `/uploads/${localSermonId}.mp4` },
        { id: "external-sermon", url: "https://example.org/sermon" },
      ];
    }
    if (sql.startsWith("DELETE FROM cicc_sermons")) {
      return { affectedRows: values.length };
    }
    if (sql.includes("DELETE FROM uploads")) {
      return { affectedRows: 2 };
    }
    assert.fail(`Unexpected query: ${sql}`);
  };

  const result = await cleanupExpiredMedia({ query, uploadDirectory });

  assert.deepEqual(result, { removedSermons: 2, removedGalleryImages: 2 });
  assert.match(
    queries[0].sql,
    /DATE_ADD\(created_at, INTERVAL 6 MONTH\) <= CURRENT_TIMESTAMP\(6\)/,
  );
  assert.deepEqual(queries[1].values, [localSermonId, "external-sermon"]);
  assert.match(
    queries[2].sql,
    /DATE_ADD\(created_at, INTERVAL 6 MONTH\) <= CURRENT_TIMESTAMP\(6\)/,
  );
  await assert.rejects(access(mediaPath), { code: "ENOENT" });
  await assert.rejects(access(thumbnailPath), { code: "ENOENT" });
});

test("keeps an expired sermon row when its media file cannot be removed", async (t) => {
  const uploadDirectory = await mkdtemp(join(tmpdir(), "cicc-retention-"));
  t.after(() => rm(uploadDirectory, { recursive: true, force: true }));

  const sermonId = "abcdefab-cdef-abcd-efab-cdefabcdefab";
  await mkdir(join(uploadDirectory, `${sermonId}.mp4`));
  const queries = [];
  const query = async (sql) => {
    queries.push(sql);
    if (sql.includes("SELECT id")) {
      return [{ id: sermonId, url: `/uploads/${sermonId}.mp4` }];
    }
    if (sql.includes("DELETE FROM uploads")) {
      return { affectedRows: 0 };
    }
    assert.fail(`Unexpected query: ${sql}`);
  };

  t.mock.method(console, "error", () => {});
  const result = await cleanupExpiredMedia({ query, uploadDirectory });

  assert.deepEqual(result, { removedSermons: 0, removedGalleryImages: 0 });
  assert.equal(queries.some((sql) => sql.startsWith("DELETE FROM cicc_sermons")), false);
});
