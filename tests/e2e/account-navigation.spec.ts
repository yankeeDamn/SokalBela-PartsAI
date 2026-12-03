import { test, expect } from "@playwright/test";
import { account, origin } from "../support/pilot";

test("public account actions are accessible on desktop and mobile", async ({
  page,
}) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Account navigation" });
  await expect(nav.getByRole("link", { name: "Sign In" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Register" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Dashboard" })).toHaveCount(0);
  await nav.getByRole("link", { name: "Register" }).click();
  await expect(
    page.getByRole("heading", { name: "Create your account" }),
  ).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toBeVisible();
  await nav.getByRole("link", { name: "Sign In" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toHaveCount(0);
  const dimensions = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width + 2);
});

test("authenticated navigation and sign-out", async ({
  playwright,
  page,
  context,
}, info) => {
  test.skip(info.project.name !== "desktop");
  const fixture = await account(playwright, "Navigation fixture");
  try {
    const state = await fixture.c.storageState();
    await context.addCookies(state.cookies);
    await page.goto(origin);
    const nav = page.getByRole("navigation", { name: "Account navigation" });
    await expect(nav.getByRole("link", { name: "Dashboard" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Register" })).toHaveCount(0);
    await nav.getByRole("link", { name: "Profile" }).click();
    await expect(page.locator("#profile")).toContainText("Navigation fixture");
    await page.setViewportSize({ width: 360, height: 800 });
    await expect(
      page.getByRole("heading", { name: "What would you like to do?" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Find spare parts" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Getting started" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 2,
      ),
    ).toBe(true);
    await expect(nav.getByRole("button", { name: "Sign out" })).toBeVisible();
    await nav.getByRole("button", { name: "Sign out" }).click();
    await expect(nav.getByRole("link", { name: "Sign In" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Dashboard" })).toHaveCount(0);
    const session = await page.request.get("/api/navigation-session");
    expect(session.ok()).toBeTruthy();
    expect((await session.json()).user).toBeNull();
    const organizations = await page.request.get("/api/v1/organizations");
    expect(organizations.status()).toBe(401);
  } finally {
    await fixture.c.dispose();
  }
});
