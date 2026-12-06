import { test, expect } from "@playwright/test";
test("component study supports manual selection, pause and reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const study = page.getByRole("figure", { name: "Component study" });
  await study.scrollIntoViewIfNeeded();
  await study
    .getByRole("button", { name: "Pause illustration motion" })
    .click();
  await expect(study).toHaveAttribute("data-paused", "true");
  for (const name of [
    "Brake drum",
    "Axle assembly",
    "Tipping cylinder",
    "Spur gear",
    "Tapered roller bearing",
  ]) {
    await study.getByRole("button", { name: "Next component" }).click();
    await expect(study.locator("figcaption strong")).toHaveText(name);
    await expect
      .poll(() =>
        study
          .getByRole("img")
          .evaluate(
            (img) =>
              img instanceof HTMLImageElement &&
              img.complete &&
              img.naturalWidth > 0,
          ),
      )
      .toBe(true);
  }
  await study.getByRole("button", { name: "Previous component" }).click();
  await expect(study.locator("figcaption strong")).toHaveText("Spur gear");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(
    study.getByRole("button", { name: "Resume illustration motion" }),
  ).toBeHidden();
  await expect(study.getByRole("img")).toHaveCSS("animation-name", "none");
});
test("category and capture shortcuts open the corresponding live tools", async ({
  page,
}) => {
  await page.goto("/");
  const first = page.locator("a.category-card").first();
  await expect(first).toBeVisible();
  const href = await first.getAttribute("href");
  const category = new URL(href!, page.url()).searchParams.get("category")!;
  await first.click();
  await expect(
    page.getByRole("combobox", { name: "Category", exact: true }),
  ).toHaveValue(category);
  for (const [label, mode] of [
    ["Upload image", "upload"],
    ["Scan barcode", "barcode"],
  ]) {
    await page.goto("/");
    await page.getByRole("link", { name: label, exact: true }).click();
    const form = page.locator("#camera form");
    await expect(form).toHaveAttribute("data-method", mode);
    await expect(
      form.getByLabel("Upload an image", { exact: false }),
    ).toBeVisible();
    await expect(form.getByLabel("Confirm part markings")).toBeEditable();
    await expect(
      form.getByRole("button", { name: "Read barcode" }),
    ).toBeDisabled();
  }
});
