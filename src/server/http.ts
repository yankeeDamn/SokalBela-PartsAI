import { createHash } from "node:crypto";
import { z } from "zod";
import { pool, Problem } from "./db";
export async function throttle(key: string, limit: number) {
  const id = createHash("sha256").update(key).digest("hex");
  const r = await pool().query(
    "INSERT INTO request_buckets(key,window_start,hits) VALUES($1,now(),1) ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN request_buckets.window_start<now()-interval '1 minute' THEN 1 ELSE request_buckets.hits+1 END,window_start=CASE WHEN request_buckets.window_start<now()-interval '1 minute' THEN now() ELSE request_buckets.window_start END RETURNING hits",
    [id],
  );
  if (r.rows[0].hits > limit)
    throw new Problem(429, "Too many requests. Try again in a minute.");
}
export async function body(req: Request, maxBytes = 512000) {
  if (
    req.headers.get("origin") !==
    new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").origin
  )
    throw new Problem(403, "Origin mismatch");
  if (!req.headers.get("content-type")?.includes("application/json"))
    throw new Problem(415, "JSON required");
  const reader = req.body?.getReader();
  if (!reader) throw new Problem(400, "Missing body");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Problem(413, "Request too large");
    }
    chunks.push(value);
  }
  try {
    return z
      .record(z.string(), z.unknown())
      .parse(JSON.parse(Buffer.concat(chunks).toString("utf8")));
  } catch {
    throw new Problem(400, "Invalid JSON object");
  }
}
export function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
export function failure(e: unknown) {
  if (e instanceof Problem) return json({ error: e.message }, e.status);
  if (e instanceof z.ZodError)
    return json(
      { error: "Check " + e.issues.map((i) => i.path.join(".")).join(", ") },
      400,
    );
  if (
    typeof e === "object" &&
    e !== null &&
    "code" in e &&
    ["23505", "23503", "23514"].includes(String(e.code))
  )
    return json(
      { error: "Conflict with an existing record or reference" },
      409,
    );
  console.error(
    "Parts API failure",
    e instanceof Error ? e.name : "unknown",
    typeof e === "object" && e && "code" in e ? e.code : "",
  );
  return json({ error: "Service unavailable" }, 503);
}
