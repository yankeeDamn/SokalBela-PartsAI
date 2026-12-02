import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import pg from "pg";
if (!process.env.MIGRATION_DATABASE_URL || !process.env.MIGRATION_DATABASE_NAME)
  throw Error("Set a dedicated migration URL and exact database name");
const client = new pg.Client({
  connectionString: process.env.MIGRATION_DATABASE_URL,
});
await client.connect();
try {
  const { rows } = await client.query("select current_database() as name");
  if (rows[0].name !== process.env.MIGRATION_DATABASE_NAME)
    throw Error("Migration database name mismatch");
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(429615271)");
  await client.query(
    "CREATE TABLE IF NOT EXISTS schema_migrations(version text PRIMARY KEY,checksum text NOT NULL,applied_at timestamptz DEFAULT now())",
  );
  for (const file of (await readdir(new URL("../migrations/", import.meta.url)))
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    const sql = await readFile(
        new URL("../migrations/" + file, import.meta.url),
        "utf8",
      ),
      digest = createHash("sha256").update(sql).digest("hex");
    const applied = await client.query(
      "SELECT checksum FROM schema_migrations WHERE version=$1",
      [file],
    );
    if (applied.rowCount) {
      if (applied.rows[0].checksum !== digest)
        throw Error("Migration checksum changed: " + file);
      continue;
    }
    await client.query(sql);
    await client.query(
      "INSERT INTO schema_migrations(version,checksum) VALUES($1,$2)",
      [file, digest],
    );
    console.log("Applied", file);
  }
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
