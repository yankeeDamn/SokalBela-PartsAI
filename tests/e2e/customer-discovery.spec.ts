import { test, expect } from "@playwright/test";

test("customer homepage exposes existing discovery tools", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const tools = page.getByRole("navigation", {
    name: "Part discovery options",
  });
  await expect(tools.getByRole("link", { name: "Open camera" })).toBeVisible();
  await expect(
    tools.getByRole("link", { name: "Scan barcode" }),
  ).toHaveAttribute("href", "/discover/?camera=1&mode=barcode#capture-barcode");
  await expect(page.locator(".epc3-study img")).toHaveCSS(
    "animation-name",
    "none",
  );
  await tools.getByRole("link", { name: "Upload image" }).click();
  await expect(page.getByLabel("Upload an image (up to 3 MB)")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Read barcode" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth + 1,
    ),
  ).toBeTruthy();
});
