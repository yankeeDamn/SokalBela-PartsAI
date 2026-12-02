import { expect, test } from "@playwright/test";
test("public supplier discovery exposes a filtered empty state", async ({
  page,
}) => {
  await page.goto("/suppliers/?region=UNKNOWN-FICTIONAL");
  await expect(
    page.getByText("No reviewed supplier listing matches these filters."),
  ).toBeVisible();
});
