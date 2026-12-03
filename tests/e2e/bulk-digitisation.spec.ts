import { test, expect } from "@playwright/test";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { account, success, origin } from "../support/pilot";

test("bulk PDF preview reads multiple pages without publishing or uploading prices", async ({
  playwright,
  browser,
  page,
}) => {
  test.setTimeout(120000);
  const url = new URL(process.env.MIGRATION_DATABASE_URL!);
  if (url.hostname !== "127.0.0.1" || url.pathname !== "/partsai_test")
    throw Error("Disposable local test database required");
  const make = "Synthetic PDF master " + randomUUID();
  const db = new pg.Client({ connectionString: url.href });
  await db.connect();
  try {
    await db.query("INSERT INTO manufacturers(name) VALUES($1)", [make]);
  } finally {
    await db.end();
  }
  const supplier = await account(playwright, "Synthetic bulk contributor");
  const context = await browser.newContext({
    storageState: await supplier.c.storageState(),
    viewport: page.viewportSize()!,
  });
  try {
    const org = await success(supplier.c, "/api/v1/organizations", {
      name: "Synthetic bulk supplier",
      kind: "supplier",
      region: "Synthetic",
    });
    await page.setContent(
      `<style>@page{size:600px 220px;margin:0}section{break-after:page}</style><section>1 Hub -00-00123 100 110 120 142</section><section>2 Brake Drum -0000124 200 220 240 283</section>`,
    );
    const pdf = await page.pdf({ preferCSSPageSize: true });
    const view = await context.newPage();
    await view.goto(origin + "/foundation/?org=" + org.id);
    const panel = view.locator("#bulk-import");
    const sent: string[] = [];
    context.on("request", (request) => {
      if (request.method() === "POST") sent.push(request.url());
    });
    await panel.getByLabel("Bulk PDF source").setInputFiles({
      name: "synthetic-bulk.pdf",
      mimeType: "application/pdf",
      buffer: pdf,
    });
    await panel.getByRole("button", { name: "Read PDF pages" }).click();
    await expect(panel.getByText(/2 candidate rows/)).toBeVisible();
    const numbers = panel.getByRole("textbox", { name: /Part number/ });
    await expect(numbers).toHaveCount(2);
    await expect(numbers.nth(0)).toHaveValue("00-00123");
    await expect(numbers.nth(1)).toHaveValue("0000124");
    await expect(panel.getByText("142", { exact: true })).toBeVisible();
    await expect(panel.getByText("283", { exact: true })).toBeVisible();
    await expect(
      panel.getByRole("button", { name: "Queue selected draft rows" }),
    ).toBeDisabled();
    expect(sent).toEqual([]);
    await panel.getByLabel("Manufacturer", { exact: true }).selectOption(make);
    await panel.getByLabel("Source owner").fill("Synthetic author");
    await panel.getByLabel("Permission scope").fill("Test-only draft");
    await panel
      .getByRole("button", { name: "Select complete unique rows" })
      .click();
    await panel.getByLabel(/I checked all selected rows/).check();
    const captured = view.waitForRequest(
      (r) =>
        r.method() === "POST" &&
        new URL(r.url()).pathname === "/api/v1/catalogue/import",
    );
    await panel
      .getByRole("button", { name: "Queue selected draft rows" })
      .click();
    const payload = (await captured).postDataJSON();
    expect(payload.rows).toEqual([
      {
        manufacturer: make,
        source_owner: "Synthetic author",
        permission_scope: "Test-only draft",
        document_reference: "synthetic-bulk.pdf",
        category: "Wheel hubs",
        original_part_number: "00-00123",
        product_name: "Hub",
        page: "1",
      },
      {
        manufacturer: make,
        source_owner: "Synthetic author",
        permission_scope: "Test-only draft",
        document_reference: "synthetic-bulk.pdf",
        category: "Brake drums",
        original_part_number: "0000124",
        product_name: "Brake Drum",
        page: "2",
      },
    ]);
    await expect(
      panel.getByText("Queued 2 rows for processing."),
    ).toBeVisible();
    const scoped = { headers: { "x-organization": org.id } };
    const queued = await (
      await supplier.c.get("/api/v1/workspace", scoped)
    ).json();
    expect(queued.jobs).toHaveLength(1);
    await success(
      supplier.c,
      "/api/v1/workspace/process-import",
      { id: queued.jobs[0].id },
      org.id,
    );
    const done = await (
      await supplier.c.get("/api/v1/workspace", scoped)
    ).json();
    expect(done.parts).toHaveLength(2);
    for (const part of done.parts) {
      expect(part.state).toBe("draft");
      expect((await supplier.c.get("/api/v1/parts/" + part.id)).status()).toBe(
        404,
      );
    }
    const dimensions = await view.evaluate(() => ({
      width: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
    }));
    expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width + 2);
  } finally {
    await context.close();
    await supplier.c.dispose();
  }
});
