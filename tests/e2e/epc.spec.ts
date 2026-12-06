import { test, expect } from "@playwright/test";
import pg from "pg";
import { deflateSync } from "node:zlib";
import { randomUUID } from "node:crypto";
import { account, post, success } from "../support/pilot";

// Original schematic: two separated rectangular components on a white field.
// Generated only inside the disposable browser-test database.
function demonstrationDiagram() {
  const width = 120;
  const height = 80;
  const pixels = Buffer.alloc(height * (width * 3 + 1), 255);
  for (let y = 0; y < height; y++) {
    pixels[y * (width * 3 + 1)] = 0;
    for (let x = 0; x < width; x++) {
      if (y > 20 && y < 65 && ((x > 15 && x < 45) || (x > 65 && x < 100))) {
        const i = y * (width * 3 + 1) + 1 + x * 3;
        pixels.set([45, 100, 160], i);
      }
    }
  }
  function chunk(type: string, data: Buffer) {
    const body = Buffer.concat([Buffer.from(type), data]);
    let crc = 0xffffffff;
    for (const byte of body) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    const header = Buffer.alloc(4);
    header.writeUInt32BE(data.length);
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([header, body, tail]);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]).toString("base64");
}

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
      image: demonstrationDiagram(),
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

    // A separate public release must not reveal private or placeholder-rights records.
    const publicPath = "/assemblies/" + id + "/";
    const permission =
      "Original schematic created for disposable EPC regression";
    const release = {
      operation: "publish",
      id,
      permission,
      attribution: "Fixture public attribution",
      confirmation: "PUBLISH",
    };
    expect((await outsider.c.get(publicPath)).status()).toBe(404);
    expect((await post(outsider.c, path, release, otherOrg)).status()).toBe(
      404,
    );
    expect(
      (
        await post(
          admin.c,
          path,
          { ...release, permission: "Internal testing" },
          org,
        )
      ).status(),
    ).toBe(409);
    expect((await post(admin.c, path, release, org)).status()).toBe(409);
    const extra = async (name: string) => {
      const number = "EPC-" + randomUUID();
      const record = await success(
        admin.c,
        "/api/v1/workspace/manage-part",
        {
          operation: "create",
          manufacturer,
          category,
          number,
          name,
          source: "Fixture source",
          permission: "Internal testing",
        },
        org,
      );
      return { id: record.id, number, name };
    };
    const second = await extra("Fixture second published component");
    const hidden = await extra("Private component must not leak");
    const placeholder = await extra("Placeholder permission must not leak");
    const publish = async (partId: string) =>
      success(
        admin.c,
        "/api/v1/workspace/admin-direct-publish",
        {
          id: partId,
          permission,
          confirmation: "PUBLISH",
        },
        org,
      );
    await publish(part);
    await publish(second.id);
    // Simulate an older invalid publication on the disposable database only.
    await db.query(
      "UPDATE parts SET state='published',permission='PUBLISH',reviewed_at=now() WHERE id=$1",
      [placeholder.id],
    );
    const expanded = [
      ...items,
      ...[second, hidden, placeholder].map((p, i) => ({
        item: String(i + 2),
        number: p.number,
        name: p.name,
        quantity: 1,
        wear: false,
        points: [{ x: 20 + i * 20, y: 20 }],
        note: "Private component note",
      })),
    ];
    await success(
      admin.c,
      path,
      { operation: "edit", id, items: expanded },
      org,
    );
    await success(admin.c, path, release, org);
    const customer = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    try {
      const page = await customer.newPage();
      await page.goto("/discover/" + part + "/");
      await page.getByRole("link", { name: "View complete assembly" }).click();
      await expect(
        page.getByRole("heading", { name: "Private fixture diagram" }),
      ).toBeVisible();
      await expect(
        page.getByText("3 published component entries"),
      ).toBeVisible();
      await expect(page.getByText(hidden.name)).toHaveCount(0);
      await expect(page.getByText(placeholder.name)).toHaveCount(0);
      await expect(page.getByText("Private component note")).toHaveCount(0);
      await page
        .getByRole("button", { name: "Item 2: " + second.name, exact: true })
        .click();
      await expect(
        page.getByRole("link", { name: "View part details" }),
      ).toHaveAttribute("href", "/discover/" + second.id + "/");
      await expect(
        page.getByRole("link", { name: "Find verified suppliers" }),
      ).toHaveAttribute("href", "/suppliers/?part=" + second.id);
      await expect(
        page.getByRole("link", { name: "Request quotation" }),
      ).toHaveAttribute(
        "href",
        "/operations/?part=" + second.id + "&section=rfq#rfq",
      );
      await page.getByRole("button", { name: "Add to pick list" }).click();
      const download = page.waitForEvent("download");
      await page
        .getByRole("button", { name: "Download CSV pick list" })
        .click();
      expect((await download).suggestedFilename()).toBe(
        "assembly-pick-list.csv",
      );
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth + 1,
        ),
      ).toBeTruthy();
    } finally {
      await customer.close();
    }
    await success(admin.c, path, { operation: "unpublish", id }, org);
    expect((await outsider.c.get(publicPath)).status()).toBe(404);
    await success(admin.c, path, release, org);
    await success(
      admin.c,
      path,
      {
        operation: "edit",
        id,
        items: expanded.map((i) =>
          i.item === "1" ? { ...i, points: [{ x: 51, y: 50 }] } : i,
        ),
      },
      org,
    );
    expect((await outsider.c.get(publicPath)).status()).toBe(404);
    await success(admin.c, path, release, org);
    await success(admin.c, path, { operation: "archive", id }, org);
    await success(admin.c, path, { operation: "restore", id }, org);
    expect((await outsider.c.get(publicPath)).status()).toBe(404);
  } finally {
    await Promise.all([admin.c.dispose(), outsider.c.dispose()]);
    await db.end();
  }
});
