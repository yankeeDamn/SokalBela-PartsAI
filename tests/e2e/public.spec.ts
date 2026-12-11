import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("discovers a sample, shows evidence and recovers from an empty result", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Find the Right Part.",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(page.locator(".plate img")).toBeVisible();
  expect(
    await page
      .locator(".plate img")
      .evaluate((img) => (img as HTMLImageElement).naturalWidth),
  ).toBeGreaterThan(0);
  await page.getByRole("link", { name: "Explore sample parts" }).click();
  await page.getByRole("searchbox").fill("ब्रेक ड्रम");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.locator("summary")).toHaveCount(1);
  await page.locator("summary").click();
  await expect(
    page.getByText("Fictional identity.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Hydraulics" }).click();
  await expect(
    page.getByText("No sample matches.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear search and filters" }).click();
  await expect(page.locator("summary")).toHaveCount(6);
  expect(errors).toEqual([]);
});
for (const kind of ["supplier", "demo"]) {
  test(
    "prepares a " + kind + " enquiry and downloads its contents",
    async ({ page }) => {
      await page.goto("/");
      await page
        .getByRole("link", {
          name:
            kind === "supplier"
              ? "Join as a Supplier"
              : "Request a Business Demo",
        })
        .first()
        .click();
      await expect(page).toHaveURL(new RegExp("/pilot/" + kind + "/$"));
      await page.getByLabel("Business name").fill("Fictional Workshop");
      await page
        .getByLabel("Business contact email")
        .fill("pilot@example.invalid");
      await page
        .getByLabel("What would you like to discuss?")
        .fill("Brake drum catalogue");
      await page.getByRole("button", { name: "Prepare enquiry" }).click();
      const saving = page.waitForEvent("download");
      await page.getByRole("button", { name: "Download brief" }).click();
      const download = await saving;
      expect(await readFile((await download.path())!, "utf8")).toContain(
        "Business: Fictional Workshop",
      );
      await page.getByLabel("Business name").fill("Changed");
      await expect(
        page.getByRole("button", { name: "Download brief" }),
      ).toHaveCount(0);
    },
  );
}
test("opens both pilot notices", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Privacy", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Privacy notice" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Terms", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Pilot terms" }),
  ).toBeVisible();
});

test("serves blank collection templates for both formats", async ({
  request,
}) => {
  const csv = await request.get("/templates/catalogue.csv");
  expect(csv.ok()).toBe(true);
  expect((await csv.text()).trim().split("\n")).toHaveLength(1);
  const xlsx = await request.get("/templates/catalogue.xlsx");
  expect(xlsx.ok()).toBe(true);
  expect((await xlsx.body()).subarray(0, 2).toString()).toBe("PK");
});

test("opens the customer camera workflow from the homepage", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "Open published catalogue" }),
  ).toHaveAttribute("href", "/discover/");
  await page.getByRole("link", { name: "Read barcode", exact: true }).click();
  await expect(page.locator("#capture-barcode")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Read barcode" }),
  ).toBeDisabled();
  await page.goto("/");
  await page.getByRole("link", { name: "Identify with a photo" }).click();
  await expect(page.locator("#camera")).toHaveAttribute("open", "");
  await expect(page.getByRole("button", { name: "Open camera" })).toBeVisible();
});

test("published discovery cards are separated and usable at both widths", async ({
  page,
}) => {
  await page.goto("/");
  const section = page.getByRole("region", { name: "Live catalogue" });
  const cards = section.locator("article");
  await expect(cards).toHaveCount(3);
  await expect(section.locator(".home-discovery-grid")).toHaveCSS(
    "display",
    "grid",
  );
  for (const card of await cards.all()) {
    await expect(card.getByRole("heading")).toBeVisible();
    await expect(card.getByRole("link")).toBeVisible();
  }
  const boxes = await cards.evaluateAll((elements) =>
    elements.map((element) => {
      const r = element.getBoundingClientRect();
      return { x: r.x, y: r.y, right: r.right, bottom: r.bottom };
    }),
  );
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      expect(
        a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y,
      ).toBe(true);
    }
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
