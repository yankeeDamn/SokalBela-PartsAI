import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";

async function seed(db) {
  const database = (await db.query("SELECT current_database() AS name")).rows[0]
    .name;
  assert.match(database, /^partsai_restore_[0-9a-f]{12}$/);
  const families = [
    "Wheel bearings",
    "Brake drums",
    "Oil seals",
    "Brake chambers",
    "Suspension bushes",
    "Tipping cylinders",
  ];
  const categories = (
    await db.query(
      "SELECT id FROM categories WHERE name=ANY($1::text[]) ORDER BY array_position($1::text[],name)",
      [families],
    )
  ).rows.map((r) => r.id);
  assert.equal(categories.length, families.length);
  const brand = "Synthetic Search Benchmark";
  await db.query("BEGIN");
  try {
    const make = (
      await db.query(
        "INSERT INTO manufacturers(name) VALUES($1) RETURNING id",
        [brand],
      )
    ).rows[0].id;
    const user = "search-benchmark-fixture";
    const reviewer = "search-benchmark-reviewer";
    await db.query(
      "INSERT INTO users(id,name,email) SELECT id,'Synthetic benchmark',id||'@example.invalid' FROM unnest($1::text[]) AS u(id)",
      [[user, reviewer]],
    );
    const org = (
      await db.query(
        "INSERT INTO organizations(name,kind,region,created_by) VALUES($1,'supplier','Synthetic',$2) RETURNING id",
        [brand, user],
      )
    ).rows[0].id;
    const res = await db.query(
      `INSERT INTO parts(manufacturer_id,category_id,original_number,normalized_number,name,aliases,source,permission,contributor,owner_org,reviewer,state,reviewed_at)
      SELECT $1,($2::uuid[])[1+i%6],'SBTEST-'||tag,'SBTEST'||tag,($3::text[])[1+i%6]||' '||tag,
      CASE WHEN i%6=0 THEN 'বিয়ারিং बेयरिंग' ELSE '' END,'Disposable synthetic fixture','Local benchmark only',$4,$5,$6,
      CASE WHEN i=1001 THEN 'draft' ELSE 'published' END, CASE WHEN i<=1000 THEN now() END
      FROM generate_series(1,1001) AS s(i) CROSS JOIN LATERAL (SELECT lpad(i::text,5,'0') AS tag) t`,
      [make, categories, families, user, org, reviewer],
    );
    assert.equal(res.rowCount, 1001);
    await db.query("ANALYZE parts");
    await db.query("COMMIT");
    return { brand, category: categories[0] };
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  }
}

async function freePort() {
  const s = createServer();
  s.listen(0, "127.0.0.1");
  await once(s, "listening");
  const port = s.address().port;
  await new Promise((resolve, reject) =>
    s.close((e) => (e ? reject(e) : resolve())),
  );
  return port;
}

export async function benchmarkSearch(db, runtime) {
  const { brand, category } = await seed(db);
  const port = await freePort();
  const origin = "http://127.0.0.1:" + port;
  const env = {
    ...process.env,
    DATABASE_URL: runtime.href,
    NEXT_PUBLIC_APP_URL: origin,
    APP_ENV: "development",
  };
  delete env.MIGRATION_DATABASE_URL;
  delete env.MIGRATION_DATABASE_NAME;
  const server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    { env, stdio: ["ignore", "ignore", "inherit"] },
  );
  const stopped = once(server, "exit");
  const exact = (rows) =>
    assert.equal(rows[0]?.original_number, "SBTEST-00042");
  const family = (rows) => {
    assert.equal(rows.length, 25);
    assert.ok(rows.every((r) => r.category === "Wheel bearings"));
  };
  const empty = (rows) => assert.equal(rows.length, 0);
  const cases = [
    ["original", { q: "SBTEST-00042" }, exact],
    ["normalized", { q: "sbtest 00042" }, exact],
    ["name", { q: "Wheel bearings 00042" }, exact],
    ["Bengali alias", { q: "বিয়ারিং", category }, family],
    ["Hindi alias", { q: "बेयरिंग", category }, family],
    ["fuzzy spelling", { q: "Wheel bearngs", category }, family],
    ["pagination", { q: "", category, offset: "25" }, family],
    ["absent", { q: "QZXQQZNONEXISTENT" }, empty],
    ["unpublished", { q: "SBTEST-01001" }, empty],
  ];
  const timings = cases.map(() => []);
  try {
    let ready = false;
    for (let i = 0; i < 120 && server.exitCode === null; i++) {
      try {
        ready = (
          await fetch(origin + "/", { signal: AbortSignal.timeout(2000) })
        ).ok;
      } catch {}
      if (ready) break;
      await delay(250);
    }
    assert.ok(ready, "Benchmark server did not start");
    for (let round = 0; round <= 15; round++) {
      for (let order = 0; order < cases.length; order++) {
        const i = (order + round) % cases.length;
        const [, params, validate] = cases[i];
        const start = performance.now();
        const response = await fetch(
          origin +
            "/api/v1/parts/search?" +
            new URLSearchParams({ ...params, brand }),
          { redirect: "error", signal: AbortSignal.timeout(10000) },
        );
        assert.equal(response.status, 200);
        const rows = await response.json();
        const elapsed = performance.now() - start;
        validate(rows);
        if (round) timings[i].push(elapsed);
      }
    }
    function percentile(values, p) {
      const sorted = [...values].sort((a, b) => a - b);
      return sorted[Math.ceil(p * sorted.length) - 1].toFixed(1);
    }
    for (const [i, [name]] of cases.entries()) {
      console.log(
        `${name}: p50 ${percentile(timings[i], 0.5)} ms, p95 ${percentile(timings[i], 0.95)} ms (n=15)`,
      );
    }
    const all = timings.flat();
    console.log(
      `Search benchmark passed: 1,000 published synthetic fixtures, 1 withheld draft, ${all.length} measured HTTP responses. p50 ${percentile(all, 0.5)} ms, p95 ${percentile(all, 0.95)} ms.`,
    );
  } finally {
    if (server.exitCode === null) server.kill("SIGTERM");
    await stopped;
  }
}
