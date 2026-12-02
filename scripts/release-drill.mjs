import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { benchmarkSearch } from "./benchmark-search.mjs";

function localTestUrl(value) {
  const url = new URL(value);
  assert.ok(
    ["postgres:", "postgresql:"].includes(url.protocol) &&
      url.hostname === "127.0.0.1" &&
      url.pathname === "/partsai_test" &&
      !url.search &&
      !url.hash,
    "Use a disposable PostgreSQL instance on IPv4 loopback named partsai_test",
  );
  return url;
}

function pgTool(command, args, url, stdio) {
  const env = {
    ...process.env,
    PGHOST: "127.0.0.1",
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: url.pathname.slice(1),
  };
  const container = process.env.POSTGRES_TEST_CONTAINER;
  if (container) {
    assert.match(container, /^[0-9a-f]{12,64}$/);
    env.PGPORT = "5432";
    const names = ["PGHOST", "PGPORT", "PGUSER", "PGPASSWORD", "PGDATABASE"];
    execFileSync(
      "docker",
      [
        "exec",
        "-i",
        ...names.flatMap((k) => ["-e", k]),
        container,
        command,
        ...args,
      ],
      { env, stdio },
    );
  } else {
    execFileSync(command, args, { env, stdio });
  }
}

async function snapshot(db) {
  const tables = (
    await db.query(
      "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
    )
  ).rows;
  const data = {};
  for (const { tablename } of tables) {
    assert.match(tablename, /^[a-z_]+$/);
    const { rows } = await db.query(
      `SELECT count(*)::int AS n, md5(coalesce(string_agg(digest, '' ORDER BY digest), '')) AS digest FROM (SELECT md5(to_jsonb(t)::text) digest FROM public."${tablename}" t) records`,
    );
    data[tablename] = rows[0];
  }
  const ddl = async (sql) => (await db.query(sql)).rows;
  return {
    data,
    policies: await ddl(
      "SELECT tablename,policyname,cmd,roles::text,qual,with_check FROM pg_policies WHERE schemaname='public' ORDER BY tablename,policyname",
    ),
    indexes: await ddl(
      "SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY tablename,indexname",
    ),
    constraints: await ddl(
      "SELECT conrelid::regclass::text AS relation,conname,pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE connamespace='public'::regnamespace AND conrelid<>0 ORDER BY relation,conname",
    ),
  };
}

const source = localTestUrl(process.env.MIGRATION_DATABASE_URL);
const runtime = localTestUrl(process.env.DATABASE_URL);
assert.equal(source.port, runtime.port);
assert.equal(runtime.username, "partsai_test_login");
assert.equal(process.env.MIGRATION_DATABASE_NAME, "partsai_test");
assert.equal(process.env.APP_ENV, "development");

const archiveDir = mkdtempSync(join(tmpdir(), "partsai-restore-"));
const archive = join(archiveDir, "fixture.dump");
const target = "partsai_restore_" + randomBytes(6).toString("hex");
const admin = new pg.Client({ connectionString: source.href });
const restored = new URL(source);
restored.pathname = "/" + target;
runtime.pathname = restored.pathname;
const copy = new pg.Client({ connectionString: restored.href });
const restricted = new pg.Client({ connectionString: runtime.href });
try {
  await admin.connect();
  const expected = await snapshot(admin);
  assert.ok(
    expected.data.organizations.n >= 2 &&
      expected.data.purchase_orders.n >= 1 &&
      expected.data.identifications.n >= 1 &&
      expected.data.audit_logs.n >= 1,
    "Run the complete E2E suite first to generate representative disposable data",
  );
  const out = openSync(archive, "wx", 0o600);
  try {
    pgTool("pg_dump", ["--format=custom", "--no-password"], source, [
      "ignore",
      out,
      "inherit",
    ]);
  } finally {
    closeSync(out);
  }
  await admin.query('CREATE DATABASE "' + target + '" TEMPLATE template0');
  const input = openSync(archive, "r");
  try {
    pgTool(
      "pg_restore",
      [
        "--dbname=" + target,
        "--single-transaction",
        "--exit-on-error",
        "--no-password",
      ],
      restored,
      [input, "inherit", "inherit"],
    );
  } finally {
    closeSync(input);
  }
  await copy.connect();
  assert.deepEqual(await snapshot(copy), expected);
  await restricted.connect();
  const role = (
    await restricted.query(
      "SELECT current_database() AS db,rolsuper,rolbypassrls,pg_has_role(current_user,'partsai_runtime','MEMBER') AS member FROM pg_roles WHERE rolname=current_user",
    )
  ).rows[0];
  assert.deepEqual(role, {
    db: target,
    rolsuper: false,
    rolbypassrls: false,
    member: true,
  });
  const sample = (
    await copy.query(
      "SELECT i.id,i.org_id,other.id AS foreign_org FROM identifications i JOIN organizations other ON other.id<>i.org_id LIMIT 1",
    )
  ).rows[0];
  for (const [org, count] of [
    [sample.org_id, 1],
    [sample.foreign_org, 0],
  ]) {
    await restricted.query("BEGIN");
    try {
      await restricted.query("SELECT set_config('parts.org',$1,true)", [org]);
      assert.equal(
        (
          await restricted.query("SELECT id FROM identifications WHERE id=$1", [
            sample.id,
          ])
        ).rowCount,
        count,
      );
    } finally {
      await restricted.query("ROLLBACK");
    }
  }
  console.log(
    `Restore passed: ${Object.keys(expected.data).length} tables, ${expected.indexes.length} indexes, ${expected.constraints.length} constraints, ${expected.policies.length} policies. Tenant visibility, data fingerprints and migration checksums match.`,
  );
  await benchmarkSearch(copy, runtime);
} finally {
  await Promise.allSettled([restricted.end(), copy.end(), admin.end()]);
  rmSync(archiveDir, { recursive: true, force: true });
}
