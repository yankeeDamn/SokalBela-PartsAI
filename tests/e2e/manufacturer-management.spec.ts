import { test, expect } from "@playwright/test";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { account, post, success } from "../support/pilot";

test("manufacturer centre preserves linked identities and permissions", async ({
  playwright,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120000);
  const url = new URL(process.env.MIGRATION_DATABASE_URL!);
  if (url.hostname !== "127.0.0.1" || url.pathname !== "/partsai_test")
    throw Error("Disposable local database required");
  const db = new pg.Client({ connectionString: url.href });
  const admin = await account(playwright, "Manufacturer administrator");
  const buyer = await account(playwright, "Manufacturer outsider");
  await db.connect();
  const path = "/api/v1/workspace/manage-manufacturer";
  try {
    const org = (
      await success(admin.c, "/api/v1/organizations", {
        kind: "workshop",
        name: "Manufacturer test " + randomUUID(),
        region: "Fixture",
      })
    ).id;
    const other = (
      await success(buyer.c, "/api/v1/organizations", {
        kind: "workshop",
        name: "Manufacturer outsider " + randomUUID(),
        region: "Fixture",
      })
    ).id;
    await db.query(
      "INSERT INTO platform_roles(user_id,role) VALUES($1,'admin')",
      [admin.id],
    );
    const name = "Fixture maker " + randomUUID();
    const create = { entity: "manufacturer", operation: "create", name };
    expect((await post(buyer.c, path, create, other)).status()).toBe(403);
    const id = (await success(admin.c, path, create, org)).id;
    expect(
      (
        await post(admin.c, path, { ...create, name: name.toUpperCase() }, org)
      ).status(),
    ).toBe(409);
    const revised = name + " revised";
    await success(
      admin.c,
      path,
      { ...create, operation: "edit", id, name: revised },
      org,
    );
    await success(admin.c, path, { ...create, operation: "archive", id }, org);
    const brand = {
      entity: "brand",
      operation: "create",
      manufacturer: id,
      name: "Fixture brand " + randomUUID(),
    };
    expect((await post(admin.c, path, brand, org)).status()).toBe(409);
    await success(admin.c, path, { ...create, operation: "restore", id }, org);
    const brandId = (await success(admin.c, path, brand, org)).id;
    const model = {
      entity: "vehicle",
      operation: "create",
      manufacturer: id,
      name: "Fixture vehicle " + randomUUID(),
    };
    const modelId = (await success(admin.c, path, model, org)).id;
    await success(
      admin.c,
      "/api/v1/workspace/variant",
      { model: modelId, name: "Fixture variant", source: "Test source" },
      org,
    );
    expect(
      (
        await post(
          admin.c,
          path,
          { ...model, id: modelId, operation: "archive" },
          org,
        )
      ).status(),
    ).toBe(409);
    expect(
      (
        await post(admin.c, path, { ...create, id, operation: "archive" }, org)
      ).status(),
    ).toBe(409);
    expect(
      (
        await post(
          admin.c,
          path,
          { ...create, id, operation: "edit", name: revised + " changed" },
          org,
        )
      ).status(),
    ).toBe(409);
    expect(
      (await db.query("SELECT name FROM manufacturers WHERE id=$1", [id]))
        .rows[0].name,
    ).toBe(revised);
    await success(
      admin.c,
      path,
      { ...brand, id: brandId, operation: "archive" },
      org,
    );
    await success(
      admin.c,
      path,
      { ...brand, id: brandId, operation: "restore" },
      org,
    );
    const context = await browser.newContext({
      storageState: await admin.c.storageState(),
      viewport: { width: 360, height: 800 },
    });
    try {
      const page = await context.newPage();
      await page.goto("/admin/manufacturers/?org=" + org);
      await expect(
        page.getByRole("heading", { name: "Manufacturer & Brand Management" }),
      ).toBeVisible();
      await page.getByLabel("Search master records").fill(revised);
      await expect(page.getByText(revised + " · Active")).toBeVisible();
      await page.getByText(revised + " · Active").click();
      await expect(
        page.getByText(
          "0 linked parts · 0 published · 1 brands · 1 vehicle models",
        ),
      ).toBeVisible();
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
        await db.query(
          "SELECT count(*)::int AS n FROM audit_logs WHERE subject=$1 AND action='manufacturer-edit'",
          [id],
        )
      ).rows[0].n,
    ).toBe(1);
  } finally {
    await Promise.all([admin.c.dispose(), buyer.c.dispose()]);
    await db.end();
  }
});
