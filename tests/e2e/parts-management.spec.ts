import { test, expect } from "@playwright/test";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { account, post, success } from "../support/pilot";

test("parts centre preserves private drafts and independent review", async ({
  playwright,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120000);
  const url = new URL(process.env.MIGRATION_DATABASE_URL!);
  if (url.hostname !== "127.0.0.1" || url.pathname !== "/partsai_test")
    throw Error("Disposable database required");
  const db = new pg.Client({ connectionString: url.href });
  const admin = await account(playwright, "Parts administrator");
  const other = await account(playwright, "Parts outsider");
  await db.connect();
  const path = "/api/v1/workspace/manage-part";
  try {
    const org = (
      await success(admin.c, "/api/v1/organizations", {
        kind: "workshop",
        name: "Parts test " + randomUUID(),
        region: "Fixture",
      })
    ).id;
    const otherOrg = (
      await success(other.c, "/api/v1/organizations", {
        kind: "workshop",
        name: "Parts outsider " + randomUUID(),
        region: "Fixture",
      })
    ).id;
    await db.query(
      "INSERT INTO platform_roles(user_id,role) VALUES($1,'admin')",
      [admin.id],
    );
    const manufacturer = (
      await success(
        admin.c,
        "/api/v1/workspace/manufacturer",
        { name: "Fixture maker " + randomUUID() },
        org,
      )
    ).id;
    const category = (
      await db.query(
        "SELECT id FROM categories WHERE archived_at IS NULL LIMIT 1",
      )
    ).rows[0].id;
    const name = "Fixture part " + randomUUID();
    const data = {
      operation: "create",
      manufacturer,
      category,
      number: "00" + randomUUID(),
      name,
      source: "Disposable fixture evidence",
      permission: "Disposable fixture permission",
      specifications: { Diameter: "100 mm" },
    };
    expect((await post(other.c, path, data, otherOrg)).status()).toBe(403);
    const id = (await success(admin.c, path, data, org)).id;
    expect((await post(admin.c, path, data, org)).status()).toBe(409);
    const revised = name + " revised";
    await success(
      admin.c,
      path,
      { ...data, id, operation: "edit", name: revised },
      org,
    );
    const row = (
      await db.query(
        "SELECT original_number,name,specifications FROM parts WHERE id=$1",
        [id],
      )
    ).rows[0];
    expect(row.original_number).toBe(data.number);
    expect(row.name).toBe(revised);
    expect(row.specifications).toEqual(data.specifications);
    expect((await other.c.get("/api/v1/parts/" + id)).status()).toBe(404);
    const context = await browser.newContext({
      storageState: await admin.c.storageState(),
      viewport: { width: 360, height: 800 },
    });
    try {
      const page = await context.newPage();
      await page.goto(
        "/admin/parts/?org=" + org + "&q=" + encodeURIComponent(revised),
      );
      await expect(
        page.getByRole("heading", { name: "Spare Parts Management" }),
      ).toBeVisible();
      await expect(page.getByRole("heading", { name: revised })).toBeVisible();
      await page.getByRole("link", { name: "Open part details" }).click();
      await expect(page.getByText("Diameter: 100 mm")).toBeVisible();
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth + 1,
        ),
      ).toBeTruthy();
    } finally {
      await context.close();
    }
    await success(
      admin.c,
      "/api/v1/workspace/review",
      { id, step: "submitted" },
      org,
    );
    expect(
      (
        await post(admin.c, path, { ...data, id, operation: "edit" }, org)
      ).status(),
    ).toBe(409);
    expect(
      (
        await post(
          admin.c,
          "/api/v1/workspace/review",
          { id, step: "published" },
          org,
        )
      ).status(),
    ).toBe(409);
    const direct = "/api/v1/workspace/admin-direct-publish";
    const publish = {
      id,
      permission: "Fixture public display authorization reference",
      confirmation: "PUBLISH",
    };
    expect((await post(other.c, direct, publish, otherOrg)).status()).toBe(403);
    expect(
      (
        await post(
          admin.c,
          direct,
          { ...publish, permission: "Internal testing" },
          org,
        )
      ).status(),
    ).toBe(409);
    expect(
      (
        await post(admin.c, direct, { ...publish, confirmation: "" }, org)
      ).status(),
    ).toBe(400);
    expect(
      (
        await post(admin.c, direct, { ...publish, permission: "PUBLISH" }, org)
      ).status(),
    ).toBe(409);
    expect((await other.c.get("/api/v1/parts/" + id)).status()).toBe(404);
    expect(
      (
        await post(admin.c, direct, { ...publish, permission: null }, org)
      ).status(),
    ).toBe(400);
    expect(
      (
        await post(admin.c, direct, { ...publish, permission: true }, org)
      ).status(),
    ).toBe(400);
    await success(admin.c, direct, publish, org);
    const published = await other.c.get("/api/v1/parts/" + id);
    expect(published.status()).toBe(200);
    expect((await published.json()).independently_reviewed).toBe(false);
    const saved = (
      await db.query(
        "SELECT state,reviewer,permission FROM parts WHERE id=$1",
        [id],
      )
    ).rows[0];
    expect(saved).toEqual({
      state: "published",
      reviewer: null,
      permission: publish.permission,
    });
    expect(
      (
        await db.query(
          "SELECT count(*)::int AS n FROM reviews WHERE part_id=$1",
          [id],
        )
      ).rows[0].n,
    ).toBe(0);
    expect(
      (
        await db.query(
          "SELECT count(*)::int AS n FROM audit_logs WHERE subject=$1 AND action='admin-direct-publish'",
          [id],
        )
      ).rows[0].n,
    ).toBe(1);
    const reviewContext = await browser.newContext({
      storageState: await admin.c.storageState(),
      viewport: { width: 390, height: 844 },
    });
    try {
      const page = await reviewContext.newPage();
      await page.goto(
        "/admin/parts/?org=" + org + "&q=" + encodeURIComponent(revised),
      );
      await expect(
        page.getByRole("heading", {
          name: "Published identities without independent review",
        }),
      ).toBeVisible();
      await page
        .getByLabel("Published identity review")
        .selectOption("independent");
      await page.getByRole("button", { name: "Apply filters" }).click();
      await expect(
        page.getByText("No parts match these filters."),
      ).toBeVisible();
      await page
        .getByLabel("Published identity review")
        .selectOption("not_recorded");
      await page.getByRole("button", { name: "Apply filters" }).click();
      await expect(page.getByRole("heading", { name: revised })).toBeVisible();
      await page.getByRole("link", { name: "Open part details" }).click();
      await expect(
        page
          .locator("#selected-part")
          .getByText("Independent identity review not recorded"),
      ).toBeVisible();
    } finally {
      await reviewContext.close();
    }
    expect((await post(admin.c, direct, publish, org)).status()).toBe(409);
  } finally {
    await Promise.all([admin.c.dispose(), other.c.dispose()]);
    await db.end();
  }
});
