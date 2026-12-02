import { test, expect } from "@playwright/test";
test("live discovery handles unknown markings and comparison", async ({
  page,
}) => {
  await page.goto("/discover/?q=UNKNOWN-FICTIONAL-TEST");
  await expect(
    page.getByText("No published matches.", { exact: false }),
  ).toBeVisible();
  await page.goto("/compare/");
  await expect(
    page.getByRole("button", { name: "Compare", exact: true }),
  ).toBeVisible();
});
