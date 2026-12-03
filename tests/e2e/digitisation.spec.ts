import { test, expect, type Page } from "@playwright/test";
import { account, success, origin } from "../support/pilot";

async function sourceDocument(page: Page) {
  await page.setContent(
    `<style>@page{size:600px 220px;margin:0}body{margin:0}section{break-after:page}img{width:580px;display:block}</style><section>SYNTHETIC TEXT REF 0007</section><img alt="">`,
  );
  await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1000;
    canvas.height = 250;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 1000, 250);
    ctx.fillStyle = "black";
    ctx.font = "bold 88px Arial";
    ctx.fillText("SB00745", 50, 160);
    const img = document.querySelector("img")!;
    img.src = canvas.toDataURL("image/png");
    await img.decode();
  });
  return page.pdf({ preferCSSPageSize: true, printBackground: true });
}

test("authorized PDF text and scanned pages stay on the device until draft confirmation", async ({
  playwright,
  browser,
  page,
}) => {
  test.setTimeout(120000);
  const supplier = await account(playwright, "Synthetic PDF contributor");
  const ctx = await browser.newContext({
    storageState: await supplier.c.storageState(),
    viewport: page.viewportSize()!,
  });
  try {
    const org = await success(supplier.c, "/api/v1/organizations", {
      name: "Synthetic PDF workshop supplier",
      kind: "supplier",
      region: "Synthetic",
    });
    const sample = await sourceDocument(page);
    const view = await ctx.newPage();
    await view.goto(origin + "/foundation/?org=" + org.id);
    const panel = view.locator("section").filter({
      has: view.getByRole("heading", {
        name: "Catalogue Digitisation Studio",
      }),
    });
    const sent: string[] = [];
    const visited = new Set<string>();
    ctx.on("request", (req) => {
      const url = new URL(req.url());
      if (url.protocol === "https:" || url.protocol === "http:")
        visited.add(url.origin);
      if (req.method() === "POST") sent.push(url.pathname);
    });
    const file = panel.getByLabel("Source image or PDF");
    const read = panel.getByRole("button", { name: "Extract text locally" });
    const text = panel.getByLabel("Review extracted source text");
    const queue = panel.getByRole("button", {
      name: "Queue reviewed draft row",
    });
    await file.setInputFiles({
      name: "synthetic-fixture.pdf",
      mimeType: "application/pdf",
      buffer: sample,
    });
    await expect(queue).toBeDisabled();
    await read.click();
    await expect(text).toHaveValue(/SYNTHETIC TEXT REF 0007/);
    await expect(panel.getByText(/PDF text extracted/)).toBeVisible();
    await panel.getByLabel(/PDF page/).fill("3");
    await read.click();
    await expect(panel.getByText(/This PDF has 2 pages/)).toBeVisible();
    await expect(queue).toBeDisabled();
    await panel.getByLabel(/PDF page/).fill("2");
    await read.click();
    await expect(text).toHaveValue(/SB\s?00745/i, { timeout: 60000 });
    await expect(panel.getByText(/OCR confidence \d+%/)).toBeVisible();
    expect(sent).toEqual([]);
    expect([...visited]).toEqual([origin]);
    await text.fill("Reviewed synthetic transcription");
    const fields = {
      manufacturer: "Synthetic make",
      category: "Wheel bearings",
      original_part_number: "SYNTHETIC-00745",
      product_name: "Synthetic part",
      source_owner: "Test author",
      permission_scope: "Disposable test only",
    };
    for (const [name, value] of Object.entries(fields))
      await panel.locator('[name="' + name + '"]').fill(value);
    await expect(panel.locator('[name="document_reference"]')).toHaveValue(
      "synthetic-fixture.pdf",
    );
    await panel.getByRole("checkbox").check();
    const submitting = view.waitForRequest(
      (r) =>
        r.url().includes("/api/v1/catalogue/import") && r.method() === "POST",
    );
    await queue.click();
    const request = await submitting;
    expect(request.postDataJSON()).toEqual({
      rows: [
        { ...fields, document_reference: "synthetic-fixture.pdf", page: "2" },
      ],
    });
    await expect(panel.getByText(/Queued draft row/)).toBeVisible();
    const result = await supplier.c.get(
      "/api/v1/parts/search?q=SYNTHETIC-00745",
    );
    expect(await result.json()).toEqual([]);
    await file.setInputFiles({
      name: "invalid.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("plain text"),
    });
    await read.click();
    await expect(panel.getByText("Choose a valid PDF document.")).toBeVisible();
    await expect(queue).toBeDisabled();
    await panel
      .getByRole("link", {
        name: "Open existing CSV / Excel import and draft queue",
      })
      .click();
    await expect(view.locator("#imports")).toHaveAttribute("open", "");
    await expect(
      view.locator("#imports").getByText(/1 pending/),
    ).toBeVisible();
  } finally {
    await ctx.close();
    await supplier.c.dispose();
  }
});
