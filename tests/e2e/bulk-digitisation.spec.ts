import { test, expect } from "@playwright/test";
import { account, success, origin } from "../support/pilot";

test("bulk PDF preview reads multiple pages without publishing or uploading prices", async ({
  playwright,
  browser,
  page,
}) => {
  test.setTimeout(120000);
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
      `<style>@page{size:600px 220px;margin:0}section{break-after:page}</style><section>1 Hub -0000123 100 110 120 142</section><section>2 Brake Drum -0000124 200 220 240 283</section>`,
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
    await expect(numbers.nth(0)).toHaveValue("0000123");
    await expect(numbers.nth(1)).toHaveValue("0000124");
    await expect(panel.getByText("142", { exact: true })).toBeVisible();
    await expect(panel.getByText("283", { exact: true })).toBeVisible();
    await expect(
      panel.getByRole("button", { name: "Queue selected draft rows" }),
    ).toBeDisabled();
    expect(sent).toEqual([]);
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
