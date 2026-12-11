import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { account, success } from "../support/pilot";

test("manual capture confirmation uses the existing tenant request workflow", async ({
  playwright,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop");
  const owner = await account(playwright, "Mobile capture fixture");
  const org = await success(owner.c, "/api/v1/organizations", {
    name: "Mobile capture workshop",
    kind: "workshop",
    region: "Test",
  });
  // Avoid fuzzy matches against catalogue fixtures created by earlier tests.
  const markings = randomUUID().replaceAll("-", "");
  const search = await owner.c.get(
    "/api/v1/parts/search?" + new URLSearchParams({ q: markings }),
  );
  expect(search.ok()).toBeTruthy();
  expect(await search.json()).toEqual([]);
  const context = await browser.newContext({
    storageState: await owner.c.storageState(),
    viewport: { width: 390, height: 844 },
  });
  try {
    const page = await context.newPage();
    await page.goto("http://127.0.0.1:4173/operations/?org=" + org.id);
    await page.getByText("Mobile part capture and identification").click();
    const panel = page.locator("details").filter({
      hasText: "Mobile part capture and identification",
    });
    await expect(
      panel.getByRole("button", { name: "Read markings (OCR)" }),
    ).toBeDisabled();
    await expect(
      panel.getByRole("button", { name: "Read barcode" }),
    ).toBeDisabled();
    await expect(
      panel.getByRole("button", { name: "Open camera" }),
    ).toBeVisible();
    await panel.getByLabel("Confirm part markings").fill(markings);
    await panel.getByRole("button", { name: "Find matching parts" }).click();
    await expect(
      panel.getByText("No published matches.", { exact: false }),
    ).toBeVisible();
    await panel
      .getByRole("button", { name: "Submit identification request" })
      .click();
    await expect(
      panel.getByText("Identification request saved", { exact: false }),
    ).toBeVisible();
    const result = await owner.c.get("/api/v1/workspace", {
      headers: { "x-organization": org.id },
    });
    expect(result.ok()).toBeTruthy();
    expect((await result.json()).identifications).toEqual(
      expect.arrayContaining([expect.objectContaining({ markings })]),
    );
    const manifest = await owner.c.get("/manifest.webmanifest");
    expect(manifest.ok()).toBeTruthy();
    expect((await manifest.json()).display).toBe("standalone");
    for (const asset of [
      "/ocr/worker.min.js",
      "/ocr/eng.traineddata.gz",
      "/ocr/icon-192.png",
      "/ocr/icon-512.png",
      "/sw.js",
    ]) {
      expect((await owner.c.get(asset)).ok(), asset).toBeTruthy();
    }
  } finally {
    await context.close();
    await owner.c.dispose();
  }
});

test("a shopper chooses one detected barcode and keeps the manufacturer filter", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "BarcodeDetector", {
      value: class {
        async detect() {
          return [{ rawValue: "TEST-A" }, { rawValue: "TEST-B" }];
        }
      },
    });
  });
  await page.goto("/discover/?camera=1&brand=Fixture");
  const panel = page.locator("#camera");
  await panel.getByLabel("Upload an image").setInputFiles({
    name: "fixture.png",
    mimeType: "image/png",
    buffer: await page
      .evaluate(() => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 1;
        return canvas.toDataURL("image/png").split(",")[1];
      })
      .then((data) => Buffer.from(data, "base64")),
  });
  await panel.getByRole("button", { name: "Read barcode" }).click();
  await expect(panel.getByLabel("Confirm part markings")).toHaveValue("");
  await panel.getByLabel("Detected barcodes").selectOption("TEST-B");
  const request = page.waitForRequest(
    (r) => new URL(r.url()).pathname === "/api/v1/parts/search",
  );
  await panel.getByRole("button", { name: "Find matching parts" }).click();
  const params = new URL((await request).url()).searchParams;
  expect(params.get("brand")).toBe("Fixture");
  expect(params.get("q")).toBe("TEST-B");
});
