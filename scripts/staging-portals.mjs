// GET-only acceptance against the independent SokalBela staging origin.
import { request } from "@playwright/test";
import assert from "node:assert/strict";

const baseURL = "https://sokalbela-parts-ai-staging.onrender.com";
const authenticated = process.argv.includes("--authenticated");
const proxyURL = process.env.HTTPS_PROXY || process.env.https_proxy;
const options = {
  baseURL,
  timeout: 90000,
  ...(proxyURL ? { proxy: { server: proxyURL } } : {}),
};
let failures = 0;
async function check(context, path, status, marker) {
  try {
    const r = await context.get(path, { maxRedirects: 0 });
    assert.equal(
      r.status(),
      status,
      "Expected HTTP " + status + ", received " + r.status(),
    );
    if (marker)
      assert.ok(
        (await r.text()).includes(marker),
        "Expected page content missing",
      );
    console.log("PASS", path.split("?")[0]);
  } catch (error) {
    failures++;
    console.error(
      "FAIL",
      path.split("?")[0],
      error instanceof assert.AssertionError
        ? error.message.split("\n")[0]
        : "Network request failed",
    );
  }
}
const guest = await request.newContext(options);
try {
  for (const [path, status, marker] of [
    ["/", 200, "Identify with a photo"],
    ["/discover/?camera=1", 200, "Open camera"],
    ["/suppliers/", 200, "Supplier directory"],
    ["/supplier/", 200, "Supplier portal"],
    ["/admin/", 200, "Super Admin sign-in"],
    ["/catalogue/import/", 200, "Catalogue import"],
    ["/services/", 200, "Request a service proposal"],
    ["/api/v1/organizations", 401],
  ])
    await check(guest, path, status, marker);
} finally {
  await guest.dispose();
}
if (authenticated) {
  for (const role of ["ADMIN", "SUPPLIER_OWNER"]) {
    const state = process.env["STAGING_" + role + "_STATE"],
      org = process.env["STAGING_" + role + "_ORG"];
    assert.ok(
      state && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(org ?? ""),
      "Configure a staging session file and organization ID for " + role,
    );
    const ctx = await request.newContext({
      ...options,
      storageState: state,
    });
    try {
      await check(ctx, "/api/v1/organizations", 200);
      if (role === "ADMIN") {
        await check(ctx, "/admin/?org=" + org, 200, "Recent audit events");
        await check(ctx, "/admin/enquiries/?org=" + org, 200, "Enquiry status");
      } else {
        await check(ctx, "/supplier/?org=" + org, 200, "Business verification");
        await check(
          ctx,
          "/catalogue/import/?format=spreadsheet&org=" + org,
          200,
          "CSV or Excel catalogue",
        );
        await check(ctx, "/admin/?org=" + org, 404);
      }
    } finally {
      await ctx.dispose();
    }
  }
} else
  console.log(
    "Public and guest checks only. Use --authenticated for the role checks.",
  );
if (failures) process.exitCode = 1;
