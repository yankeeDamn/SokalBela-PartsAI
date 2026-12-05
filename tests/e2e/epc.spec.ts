import { test, expect } from "@playwright/test";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { account, post, success } from "../support/pilot";

test("private EPC links existing parts and rejects other workspaces", async ({
  playwright,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120000);
  const url = new URL(process.env.MIGRATION_DATABASE_URL!);
  if (url.hostname !== "127.0.0.1" || url.pathname !== "/partsai_test")
    throw Error("Disposable database required");
  const db = new pg.Client({ connectionString: url.href });
  const admin = await account(playwright, "EPC administrator");
  const outsider = await account(playwright, "EPC outsider");
  const path = "/api/v1/workspace/epc";
  await db.connect();
  try {
    const org = (
      await success(admin.c, "/api/v1/organizations", {
        kind: "workshop",
        name: "EPC " + randomUUID(),
        region: "Fixture",
      })
    ).id;
    const otherOrg = (
      await success(outsider.c, "/api/v1/organizations", {
        kind: "workshop",
        name: "EPC outsider " + randomUUID(),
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
        {
          name: "EPC fixture " + randomUUID(),
        },
        org,
      )
    ).id;
    const category = (
      await db.query(
        "SELECT id FROM categories WHERE archived_at IS NULL LIMIT 1",
      )
    ).rows[0].id;
    const number = "EPC-" + randomUUID();
    const part = (
      await success(
        admin.c,
        "/api/v1/workspace/manage-part",
        {
          operation: "create",
          manufacturer,
          category,
          number,
          name: "Fixture axle part",
          source: "Fixture source",
          permission: "Internal testing",
          specifications: { Diameter: "100 mm" },
        },
        org,
      )
    ).id;
    const items = [
      {
        item: "1",
        number,
        name: "Fixture axle part",
        quantity: 2,
        wear: true,
        points: [{ x: 50, y: 50 }],
        note: "",
      },
      {
        item: "1.1",
        number,
        name: "Fixture repeated part",
        quantity: 4,
        wear: false,
        points: [{ x: 75, y: 75 }],
        note: "",
      },
    ];
    const payload = {
      operation: "import",
      manufacturer,
      title: "Private fixture diagram",
      source: "Disposable fixture",
      rights: "Internal testing",
      confirmPrivate: true,
      image:
        "iVBORw0KGgoAAAANSUhEUgAAADwAAAAoCAIAAAAt2Q6oAAAAR0lEQVR4nO3OQQ0AIRAAseP8e1488BhC0irompnvNf/twAnpinRFuiJdka5IV6Qr0hXpinRFuiJdka5IV6Qr0hXpinRFurIBCe0DTR7xkQEAAAAASUVORK5CYII=",
      items,
    };
    expect((await post(outsider.c, path, payload, otherOrg)).status()).toBe(
      403,
    );
    expect(
      (
        await post(admin.c, path, { ...payload, confirmPrivate: false }, org)
      ).status(),
    ).toBe(400);
    const id = (await success(admin.c, path, payload, org)).id;
    expect(
      (
        await post(
          admin.c,
          path,
          { operation: "edit", id, items: [items[0], items[0]] },
          org,
        )
      ).status(),
    ).toBe(400);
    await db.query(
      "INSERT INTO platform_roles(user_id,role) VALUES($1,'admin')",
      [outsider.id],
    );
    expect(
      (
        await post(outsider.c, path, { operation: "archive", id }, otherOrg)
      ).status(),
    ).toBe(404);
    expect((await outsider.c.get("/api/v1/parts/" + part)).status()).toBe(404);
    const context = await browser.newContext({
      storageState: await admin.c.storageState(),
      viewport: { width: 390, height: 844 },
    });
    try {
      const page = await context.newPage();
      await page.goto("/admin/epc/?org=" + org + "&assembly=" + id);
      await expect(
        page.getByRole("heading", {
          name: "Electronic Parts Catalogue Studio",
        }),
      ).toBeVisible();
      await expect(
        page.getByText("2 component entries · 2 exact matches · Pick list: 0"),
      ).toBeVisible();
      await page
        .getByRole("button", {
          name: "Item 1.1: Fixture repeated part",
          exact: true,
        })
        .click();
      await expect(page.getByText(/Quantity per set: 4/)).toBeVisible();
      await expect(page.getByText("Diameter: 100 mm")).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Open master part details" }),
      ).toHaveAttribute("href", "/admin/parts/?org=" + org + "&part=" + part);
      await page.getByRole("button", { name: "Add to pick list" }).click();
      await expect(
        page.getByRole("heading", { name: "Private pick list" }),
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
    await success(admin.c, path, { operation: "archive", id }, org);
    await success(admin.c, path, { operation: "restore", id }, org);
    const saved = (
      await db.query("SELECT state FROM parts WHERE id=$1", [part])
    ).rows[0];
    expect(saved.state).toBe("draft");
  } finally {
    await Promise.all([admin.c.dispose(), outsider.c.dispose()]);
    await db.end();
  }
});
