import { test, expect } from "@playwright/test";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { account, post, success } from "../support/pilot";

test("administrator manages categories without removing referenced data", async ({
  playwright,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120000);
  const url = new URL(process.env.MIGRATION_DATABASE_URL!);
  if (url.hostname !== "127.0.0.1" || url.pathname !== "/partsai_test")
    throw Error("Disposable local database required");
  const db = new pg.Client({ connectionString: url.href });
  const admin = await account(playwright, "Category administrator");
  const buyer = await account(playwright, "Category outsider");
  await db.connect();
  const path = "/api/v1/workspace/manage-category";
  try {
    const org = (
      await success(admin.c, "/api/v1/organizations", {
        kind: "workshop",
        name: "Category test " + randomUUID(),
        region: "Fixture",
      })
    ).id;
    const other = (
      await success(buyer.c, "/api/v1/organizations", {
        kind: "workshop",
        name: "Category outsider " + randomUUID(),
        region: "Fixture",
      })
    ).id;
    await db.query(
      "INSERT INTO platform_roles(user_id,role) VALUES($1,'admin')",
      [admin.id],
    );
    const name = "Test category " + randomUUID();
    const data = { name, group: "Test group", description: "Fixture only" };
    expect(
      (
        await post(buyer.c, path, { operation: "create", ...data }, other)
      ).status(),
    ).toBe(403);
    const id = (
      await success(admin.c, path, { operation: "create", ...data }, org)
    ).id;
    const renamed = name + " revised";
    await success(
      admin.c,
      path,
      { operation: "edit", id, ...data, name: renamed },
      org,
    );
    expect(
      (
        await db.query("SELECT name,group_name FROM categories WHERE id=$1", [
          id,
        ])
      ).rows[0],
    ).toEqual({ name: renamed, group_name: "Test group" });
    const context = await browser.newContext({
      storageState: await admin.c.storageState(),
      viewport: { width: 360, height: 800 },
    });
    try {
      const page = await context.newPage();
      await page.goto("/admin/categories/?org=" + org);
      await expect(
        page.getByRole("heading", { name: "Category Management" }),
      ).toBeVisible();
      await page.getByLabel("Search categories").fill(renamed);
      await expect(page.getByText(renamed + " · Active")).toBeVisible();
      await page.getByText(renamed + " · Active").click();
      await page
        .getByRole("button", { name: "Archive unused category" })
        .click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText(renamed);
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByText(renamed + " · Active")).toBeVisible();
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
    expect(
      (
        await post(
          admin.c,
          path,
          { operation: "delete", id, confirmation: "DELETE" },
          org,
        )
      ).status(),
    ).toBe(409);
    await success(admin.c, path, { operation: "archive", id }, org);
    expect(
      (
        await db.query(
          "SELECT archived_at IS NOT NULL AS archived FROM categories WHERE id=$1",
          [id],
        )
      ).rows[0].archived,
    ).toBe(true);
    await success(admin.c, path, { operation: "restore", id }, org);
    const make = (
      await success(
        admin.c,
        "/api/v1/workspace/manufacturer",
        { name: "Fixture " + randomUUID() },
        org,
      )
    ).id;
    const part = (
      await success(
        admin.c,
        "/api/v1/workspace/draft",
        {
          manufacturer: make,
          category: id,
          number: randomUUID(),
          name: "Fixture part",
          source: "Disposable test source",
          permission: "Disposable test permission",
        },
        org,
      )
    ).id;
    expect(
      (await post(admin.c, path, { operation: "archive", id }, org)).status(),
    ).toBe(409);
    expect(
      (await db.query("SELECT category_id FROM parts WHERE id=$1", [part]))
        .rows[0].category_id,
    ).toBe(id);
    const unused = (
      await success(
        admin.c,
        path,
        { operation: "create", ...data, name: name + " unused" },
        org,
      )
    ).id;
    await success(admin.c, path, { operation: "archive", id: unused }, org);
    expect(
      (
        await post(admin.c, path, { operation: "delete", id: unused }, org)
      ).status(),
    ).toBe(400);
    await success(
      admin.c,
      path,
      { operation: "delete", id: unused, confirmation: "DELETE" },
      org,
    );
    expect(
      (await db.query("SELECT id FROM categories WHERE id=$1", [unused]))
        .rowCount,
    ).toBe(0);
    expect(
      (
        await db.query(
          "SELECT count(*)::int AS n FROM audit_logs WHERE subject=$1 AND action='category-delete'",
          [unused],
        )
      ).rows[0].n,
    ).toBe(1);
  } finally {
    await Promise.all([admin.c.dispose(), buyer.c.dispose()]);
    await db.end();
  }
});
