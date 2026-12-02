import pg from "pg";
const url = new URL(process.env.MIGRATION_DATABASE_URL);
if (
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  url.pathname !== "/partsai_test"
)
  throw Error("Only disposable local partsai_test is supported");
const db = new pg.Client({ connectionString: url.href });
await db.connect();
try {
  await db.query(
    "DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='partsai_test_login') THEN CREATE ROLE partsai_test_login LOGIN PASSWORD 'local-ci-runtime'; END IF; END $$",
  );
  await db.query("GRANT partsai_runtime TO partsai_test_login");
} finally {
  await db.end();
}
