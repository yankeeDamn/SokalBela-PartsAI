import { test, expect } from "@playwright/test";
test("live discovery handles unknown markings and comparison", async ({
  page,
}) => {
  await page.goto("/discover/?q=UNKNOWN-FICTIONAL-TEST");
  await expect(
    page.getByRole("link", { name: "Identify with a photo" }),
  ).toHaveAttribute("href", /camera=1#camera$/);
  await expect(
    page.getByText("No published matches.", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Request part identification" }),
  ).toHaveAttribute("href", /marking=UNKNOWN-FICTIONAL-TEST/);
  await page.getByText("Filter by manufacturer or category").click();
  const category = page.getByRole("combobox", {
    name: "Category",
    exact: true,
  });
  await category.selectOption({ index: 1 });
  const chosen = await category.inputValue();
  await page.getByRole("button", { name: "Find parts", exact: true }).click();
  await expect(category).toHaveValue(chosen);
  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/discover\/$/);
  await page.getByRole("link", { name: "Identify with a photo" }).click();
  await expect(page.getByRole("button", { name: "Open camera" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Read barcode" }),
  ).toBeDisabled();
  await expect(page.getByLabel("Confirm part markings")).toBeVisible();
  await page.goto("/compare/");
  await expect(
    page.getByRole("button", { name: "Compare", exact: true }),
  ).toBeVisible();
});
