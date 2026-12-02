import { chromium, request } from "@playwright/test";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

const origin = "https://sokalbela-parts-ai-staging.onrender.com";
const nonce = randomUUID();
const contexts = [];
let browser;
let failed = 0;

async function check(name, action) {
  try {
    await action();
    console.log("PASS " + name);
  } catch (error) {
    failed++;
    console.error("FAIL " + name + ": " + (error?.message ?? "unknown"));
  }
}

async function api() {
  const c = await request.newContext({ baseURL: origin, timeout: 90000 });
  contexts.push(c);
  return c;
}

async function post(c, path, data, org = "") {
  let response = await c.post(path, {
    headers: { origin, "x-organization": org },
    data,
  });
  if (response.status() === 429) {
    await new Promise((resolve) => setTimeout(resolve, 65000));
    response = await c.post(path, {
      headers: { origin, "x-organization": org },
      data,
    });
  }
  return response;
}

async function ok(c, path, data, org) {
  const r = await post(c, path, data, org);
  assert.ok(r.ok(), path + " returned " + r.status());
  return r.json();
}

async function actor(tag, kind) {
  const c = await api();
  const email = "phase-i-" + nonce + "-" + tag + "@example.invalid";
  const password = randomUUID() + "-Aa1!";
  await ok(c, "/api/auth/sign-up/email", {
    email,
    password,
    name: "STAGING TEST " + tag,
  });
  assert.equal((await post(c, "/api/auth/sign-out", {})).ok(), true);
  assert.equal((await c.get("/api/v1/organizations")).status(), 401);
  await ok(c, "/api/auth/sign-in/email", { email, password });
  const org = await ok(c, "/api/v1/organizations", {
    name: "STAGING TEST " + tag + " " + nonce.slice(0, 8),
    region: "STAGING TEST",
    kind,
  });
  return { c, org: org.id };
}

try {
  const anonymous = await api();
  await check("public HTTPS and anonymous API denial", async () => {
    assert.ok((await anonymous.get("/")).ok());
    assert.equal((await anonymous.get("/api/v1/organizations")).status(), 401);
    assert.equal(
      (
        await anonymous.get("/api/media/00000000-0000-4000-8000-000000000000")
      ).status(),
      404,
    );
  });
  await check("catalogue and PWA asset availability", async () => {
    const categories = await anonymous.get("/api/v1/categories");
    assert.ok(categories.ok());
    assert.ok((await categories.json()).length >= 22);
    assert.ok((await anonymous.get("/api/v1/parts/search?q=fixture")).ok());
    assert.ok((await anonymous.get("/discover/")).ok());
    const manifest = await anonymous.get("/manifest.webmanifest");
    assert.ok(manifest.ok());
    assert.equal((await manifest.json()).display, "standalone");
    for (const path of [
      "/ocr/worker.min.js",
      "/ocr/eng.traineddata.gz",
      "/ocr/icon-192.png",
      "/ocr/icon-512.png",
      "/sw.js",
    ]) {
      assert.ok((await anonymous.get(path)).ok(), path);
    }
  });
  let buyer;
  let seller;
  await check("registration, session revocation and sign-in", async () => {
    buyer = await actor("buyer", "workshop");
    seller = await actor("supplier", "supplier");
  });
  if (buyer && seller) {
    await check("tenant isolation and supplier access controls", async () => {
      const denied = await seller.c.get("/api/v1/workspace", {
        headers: { "x-organization": buyer.org },
      });
      assert.equal(denied.status(), 403);
      await ok(
        buyer.c,
        "/api/v1/parts/identify",
        { markings: "STAGING TEST " + nonce },
        buyer.org,
      );
      const own = await buyer.c.get("/api/v1/workspace", {
        headers: { "x-organization": buyer.org },
      });
      assert.ok(own.ok());
      const ownRecords = (await own.json()).identifications;
      assert.ok(ownRecords.some((x) => x.markings.includes(nonce)));
      const other = await seller.c.get("/api/v1/workspace", {
        headers: { "x-organization": seller.org },
      });
      assert.ok(other.ok());
      assert.equal((await other.json()).identifications.length, 0);
      await ok(
        seller.c,
        "/api/v1/workspace/supplier-profile",
        { reference: "STAGING TEST ONLY", contact: "STAGING TEST ONLY" },
        seller.org,
      );
      const forbidden = await post(
        seller.c,
        "/api/v1/workspace/approve-supplier",
        { id: seller.org },
        seller.org,
      );
      assert.equal(forbidden.status(), 403);
    });
    await check("mobile workspace, OCR and offline navigation", async () => {
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_PATH,
      });
      const context = await browser.newContext({
        storageState: await buyer.c.storageState(),
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      await page.goto(origin + "/operations/?org=" + buyer.org, {
        timeout: 90000,
      });
      await page.getByText("Mobile part capture and identification").click();
      const panel = page.locator("details").filter({
        hasText: "Mobile part capture and identification",
      });
      const png = await page.evaluate(() => {
        const canvas = document.createElement("canvas");
        canvas.width = 800;
        canvas.height = 200;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, 800, 200);
        ctx.fillStyle = "black";
        ctx.font = "bold 80px Arial";
        ctx.fillText("AB12345", 25, 130);
        return canvas.toDataURL("image/png").split(",")[1];
      });
      await panel.locator('input[type="file"]').setInputFiles({
        name: "synthetic-marking.png",
        mimeType: "image/png",
        buffer: Buffer.from(png, "base64"),
      });
      await panel.getByRole("button", { name: "Read markings (OCR)" }).click();
      await panel
        .getByText("Review and correct the markings before submitting.", {
          exact: true,
        })
        .waitFor({ timeout: 90000 });
      const marking = await panel
        .getByLabel("Confirm part markings")
        .inputValue();
      assert.match(marking.replace(/\s/g, ""), /AB12345/i);
      await panel
        .getByRole("button", { name: "Submit identification request" })
        .click();
      await panel
        .getByText("Identification request saved", { exact: false })
        .waitFor();
      const dimensions = await page.evaluate(() => ({
        width: document.documentElement.clientWidth,
        scroll: document.documentElement.scrollWidth,
      }));
      assert.ok(
        dimensions.scroll <= dimensions.width + 2,
        "Horizontal overflow",
      );
      await page.evaluate(() => navigator.serviceWorker.ready);
      await context.setOffline(true);
      await page.goto(origin + "/workspace/?offline-test=" + nonce);
      await page.getByRole("heading", { name: "You are offline" }).waitFor();
      await context.close();
    });
    await check("logout invalidates authenticated API", async () => {
      assert.ok((await post(buyer.c, "/api/auth/sign-out", {})).ok());
      assert.equal((await buyer.c.get("/api/v1/organizations")).status(), 401);
    });
  }
} finally {
  await browser?.close();
  await Promise.all(contexts.map((c) => c.dispose()));
}
if (failed) process.exitCode = 1;
