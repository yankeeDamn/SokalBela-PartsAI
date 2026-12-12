import { test, expect } from "@playwright/test";
import pg from "pg";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import sharp from "sharp";
import { account, origin, post, success } from "../support/pilot";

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
    const hdPath = "/api/epc/image";
    const hdPng = await sharp(randomBytes(1200 * 1200 * 3), {
      raw: { width: 1200, height: 1200, channels: 3 },
    })
      .png({ compressionLevel: 0 })
      .toBuffer();
    expect(hdPng.length).toBeGreaterThan(3300000);
    expect(hdPng.length).toBeLessThanOrEqual(5000000);
    const hdPayload = {
      ...payload,
      title: "Private HD fixture",
      image: hdPng.toString("base64"),
    };
    expect((await post(outsider.c, hdPath, hdPayload, otherOrg)).status()).toBe(
      403,
    );
    expect((await post(admin.c, path, hdPayload, org)).status()).toBe(413);
    expect(
      (
        await post(
          admin.c,
          hdPath,
          { ...hdPayload, image: Buffer.alloc(5000001).toString("base64") },
          org,
        )
      ).status(),
    ).toBe(413);
    const imageStart = Date.now();
    const hdId = (await success(admin.c, hdPath, hdPayload, org)).id;
    console.log(
      "EPC HD image upload and processing: " +
        (Date.now() - imageStart) +
        " ms",
    );
    const hdStored = (
      await db.query(
        "SELECT image,published_at FROM epc_assemblies WHERE id=$1",
        [hdId],
      )
    ).rows[0];
    expect(hdStored.image.length).toBeLessThanOrEqual(3000000);
    expect(hdStored.published_at).toBeNull();
    const hdMeta = await sharp(hdStored.image).metadata();
    expect(hdMeta.width).toBe(1200);
    expect(hdMeta.height).toBe(1200);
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
    const bulkNumber = "00-" + randomUUID();
    const conflictNumber = "CONFLICT-" + randomUUID();
    const bulkItems = [
      { ...items[0], item: "1", number: bulkNumber },
      { ...items[0], item: "2", number: conflictNumber },
      { ...items[1], item: "3", number: conflictNumber },
    ];
    const bulkId = (
      await success(
        admin.c,
        path,
        { ...payload, title: "Bulk master fixture", items: bulkItems },
        org,
      )
    ).id;
    const bulkBefore = (
      await db.query(
        "SELECT items,image,updated_at::text AS revision FROM epc_assemblies WHERE id=$1",
        [bulkId],
      )
    ).rows[0];
    const bulk = {
      operation: "create-master-drafts",
      id: bulkId,
      revision: bulkBefore.revision,
      reviewed: true,
      permission: "Internal testing",
      entries: [{ item: "1", category }],
    };
    expect((await post(outsider.c, path, bulk, otherOrg)).status()).toBe(404);
    expect(
      (await post(admin.c, path, { ...bulk, reviewed: false }, org)).status(),
    ).toBe(400);
    expect(
      (
        await post(
          admin.c,
          path,
          { ...bulk, entries: [{ item: "2", category }] },
          org,
        )
      ).status(),
    ).toBe(409);
    const bulkContext = await browser.newContext({
      storageState: await admin.c.storageState(),
      viewport: { width: 390, height: 844 },
    });
    try {
      const page = await bulkContext.newPage();
      await page.goto("/admin/epc/?org=" + org + "&assembly=" + bulkId);
      const editor = page.locator("#epc-master-drafts");
      await editor
        .getByRole("button", { name: "Select up to 50 ready candidates" })
        .click();
      const create = editor.getByRole("button", {
        name: "Create selected master drafts",
      });
      await expect(
        editor.getByText("Choose categories for references: 1"),
      ).toBeVisible();
      await expect(create).toBeDisabled();
      await editor
        .getByLabel("Category for selected components without a category")
        .selectOption(category);
      await editor
        .getByRole("button", { name: "Assign category to missing selections" })
        .click();
      await expect(
        editor.getByLabel("Category for item 1", { exact: true }),
      ).toHaveValue(category);
      await editor
        .getByLabel("Documented usage permission for selected master records")
        .fill("Internal testing");
      await editor.getByLabel(/I checked the source identities/).check();
      await expect(create).toBeEnabled();
      await editor
        .getByLabel("Category for item 1", { exact: true })
        .selectOption("");
      await expect(create).toBeDisabled();
    } finally {
      await bulkContext.close();
    }
    const draftResult = await success(admin.c, path, bulk, org);
    expect(draftResult.created).toHaveLength(1);
    const createdMaster = draftResult.created[0].id;
    const savedMaster = (
      await db.query(
        "SELECT original_number,name,state,owner_org,specifications FROM parts WHERE id=$1",
        [createdMaster],
      )
    ).rows[0];
    expect(savedMaster).toEqual({
      original_number: bulkNumber,
      name: bulkItems[0].name,
      state: "draft",
      owner_org: org,
      specifications: {},
    });
    const replay = await success(admin.c, path, bulk, org);
    expect(replay.created).toHaveLength(0);
    expect(replay.skipped).toBe(1);
    const bulkAfter = (
      await db.query(
        "SELECT items,image,published_at,updated_at::text AS revision FROM epc_assemblies WHERE id=$1",
        [bulkId],
      )
    ).rows[0];
    expect(bulkAfter.items).toEqual(bulkBefore.items);
    expect(bulkAfter.image.equals(bulkBefore.image)).toBe(true);
    expect(bulkAfter.revision).toBe(bulkBefore.revision);
    expect(bulkAfter.published_at).toBeNull();
    expect(
      (await outsider.c.get("/api/v1/parts/" + createdMaster)).status(),
    ).toBe(404);

    expect(
      (
        await post(outsider.c, path, { operation: "archive", id }, otherOrg)
      ).status(),
    ).toBe(404);
    const beforeCrop = (
      await db.query(
        "SELECT items,image,source,rights,updated_at::text AS revision FROM epc_assemblies WHERE id=$1",
        [hdId],
      )
    ).rows[0];
    const crop = {
      operation: "save-component-regions",
      id: hdId,
      revision: beforeCrop.revision,
      reviewed: true,
      regions: [{ item: "1", region: { x: 20, y: 25, width: 10, height: 15 } }],
    };
    expect((await post(outsider.c, path, crop, otherOrg)).status()).toBe(404);
    expect(
      (await post(admin.c, path, { ...crop, reviewed: false }, org)).status(),
    ).toBe(400);
    expect(
      (
        await post(
          admin.c,
          path,
          { ...crop, regions: [{ item: "missing", region: null }] },
          org,
        )
      ).status(),
    ).toBe(400);
    await success(admin.c, path, crop, org);
    const afterCrop = (
      await db.query(
        "SELECT items,image,source,rights,published_at FROM epc_assemblies WHERE id=$1",
        [hdId],
      )
    ).rows[0];
    expect(afterCrop.items).toEqual([
      { ...beforeCrop.items[0], region: crop.regions[0].region },
      beforeCrop.items[1],
    ]);
    expect(afterCrop.image.equals(beforeCrop.image)).toBe(true);
    expect(afterCrop.source).toBe(beforeCrop.source);
    expect(afterCrop.rights).toBe(beforeCrop.rights);
    expect(afterCrop.published_at).toBeNull();
    expect((await post(admin.c, path, crop, org)).status()).toBe(409);
    const cropContext = await browser.newContext({
      storageState: await admin.c.storageState(),
      viewport: { width: 390, height: 844 },
    });
    try {
      const cropPage = await cropContext.newPage();
      await cropPage.goto("/admin/epc/?org=" + org + "&assembly=" + hdId);
      const viewer = cropPage.locator("#epc-inspect");
      await expect(
        viewer.getByRole("img", {
          name: "Mapped component image: Fixture axle part",
        }),
      ).toBeVisible();
      await viewer
        .getByRole("button", { name: "Map component images", exact: true })
        .click();
      const editor = viewer.getByRole("region", {
        name: "Component image mapping",
      });
      const cropPackage = {
        assemblyId: hdId,
        imageSha256: createHash("sha256")
          .update(beforeCrop.image)
          .digest("hex"),
        regions: [
          {
            item: "1",
            number: items[0].number,
            region: { x: 1, y: 1, width: 5, height: 5 },
          },
          {
            item: "1.1",
            number: items[1].number,
            region: { x: 60, y: 60, width: 15, height: 15 },
            note: "Fixture crop review",
          },
        ],
      };
      await editor
        .getByLabel("Import prepared component crops (JSON)")
        .setInputFiles({
          name: "fixture-crops.json",
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify(cropPackage)),
        });
      await expect(
        editor.getByRole("img", { name: "Suggested source crop for 1.1" }),
      ).toBeVisible();
      await expect(
        editor.getByRole("img", {
          name: "Suggested source crop for 1",
          exact: true,
        }),
      ).toHaveCount(0);
      await editor.getByRole("checkbox", { name: /Reference 1\.1/ }).check();
      await editor
        .getByRole("button", { name: "Accept reviewed component images" })
        .click();
      await editor.getByLabel("Component to crop").selectOption("1.1");
      await editor.getByLabel("X (%)", { exact: true }).fill("60");
      await editor.getByLabel("Y (%)", { exact: true }).fill("60");
      await editor.getByLabel("Width (%)").fill("15");
      await editor.getByLabel("Height (%)").fill("15");
      await editor
        .getByRole("button", { name: "Apply crop coordinates" })
        .click();
      await editor
        .getByLabel(
          "I reviewed the changed regions against the authorized source.",
        )
        .check();
      await editor
        .getByRole("button", { name: "Save component images" })
        .click();
      await expect(editor).toHaveCount(0);
      await viewer
        .getByRole("button", { name: "Item 1.1: Fixture repeated part" })
        .click();
      await expect(
        viewer.getByRole("img", {
          name: "Mapped component image: Fixture repeated part",
        }),
      ).toBeVisible();
    } finally {
      await cropContext.close();
    }
    const finalCrop = (
      await db.query("SELECT items,image FROM epc_assemblies WHERE id=$1", [
        hdId,
      ])
    ).rows[0];
    expect(
      finalCrop.items.map((item: { points: unknown }) => item.points),
    ).toEqual(items.map((item) => item.points));
    expect(finalCrop.image.equals(beforeCrop.image)).toBe(true);
    expect(finalCrop.items[0].region).toEqual(crop.regions[0].region);
    expect(finalCrop.items[1].region).toEqual({
      x: 60,
      y: 60,
      width: 15,
      height: 15,
    });
    expect((await outsider.c.get("/api/v1/parts/" + part)).status()).toBe(404);
    const media = await admin.c.post("/api/media", {
      headers: {
        origin,
        "content-type": "image/png",
        "x-organization": org,
        "x-part": part,
        "x-view": "illustration",
        "x-source": "Original fixture artwork",
        "x-rights": "Internal testing",
      },
      data: hdPng,
    });
    expect(media.status()).toBe(201);
    const mediaId = (await media.json()).id;
    expect((await outsider.c.get("/api/media/" + mediaId)).status()).toBe(404);
    const context = await browser.newContext({
      storageState: await admin.c.storageState(),
      viewport: { width: 390, height: 844 },
    });
    try {
      const page = await context.newPage();
      await page.goto("/admin/images/?org=" + org + "&status=pending");
      await expect(
        page.getByRole("heading", { name: "Technical Image Library" }),
      ).toBeVisible();
      await expect(
        page.getByText("Source: Original fixture artwork"),
      ).toBeVisible();
      await expect(
        page.getByRole("img", { name: "Fixture axle part — illustration" }),
      ).toBeVisible();
      const otherLibrary = await outsider.c.get(
        "/admin/images/?org=" + otherOrg + "&q=" + encodeURIComponent(number),
      );
      expect(otherLibrary.status()).toBe(200);
      expect(await otherLibrary.text()).not.toContain(
        "Original fixture artwork",
      );
      const pdfPage = await context.newPage();
      await pdfPage.setContent(
        "<style>@page{size:600px 220px;margin:0}section{break-after:page}</style><section>TABLE PAGE ONE</section><section>TABLE PAGE TWO</section>",
      );
      const pdf = await pdfPage.pdf({ preferCSSPageSize: true });
      await pdfPage.close();
      await page.goto("/admin/epc/?org=" + org + "&step=build");
      const builder = page.locator("#epc-build");
      await builder.getByText("Use a manufacturer PDF catalogue").click();
      await builder.getByLabel("PDF catalogue", { exact: true }).setInputFiles({
        name: "disposable-table.pdf",
        mimeType: "application/pdf",
        buffer: pdf,
      });
      const extract = builder.getByRole("button", {
        name: "Extract PDF table text",
      });
      const extracted = builder.getByLabel(/Extracted source text/);
      const started = Date.now();
      await extract.click();
      await expect(extracted).toHaveValue(/TABLE PAGE ONE/);
      console.log(
        "EPC selectable PDF extraction: " + (Date.now() - started) + " ms",
      );
      await builder.getByLabel("Parts table page").fill("2");
      await expect(extracted).toHaveCount(0);
      await expect(
        builder.getByRole("button", {
          name: "Suggest component rows from extracted text",
        }),
      ).toHaveCount(0);
      await extract.click();
      await expect(extracted).toHaveValue(/TABLE PAGE TWO/);
      await page.goto("/admin/epc/?org=" + org + "&assembly=" + id);
      await expect(
        page.getByRole("heading", {
          name: "Electronic Parts Catalogue Studio",
        }),
      ).toBeVisible();
      const adminNav = page.getByRole("navigation", {
        name: "Super Admin tools",
      });
      await expect(
        adminNav.getByRole("link", { name: "EPC Studio" }),
      ).toHaveAttribute("aria-current", "page");
      await expect(
        adminNav.getByRole("link", { name: "Spare parts", exact: true }),
      ).toHaveAttribute("href", "/admin/parts/?org=" + org);
      const workflow = page.getByRole("navigation", {
        name: "Catalogue workflow",
      });
      await expect(
        workflow.getByRole("link", { name: /Create & import/ }),
      ).toHaveAttribute("href", "#epc-library");
      await expect(
        workflow.getByRole("link", { name: /Map & inspect/ }),
      ).toHaveAttribute("href", "#epc-inspect");
      await expect(
        workflow.getByRole("link", { name: /Review & publish/ }),
      ).toHaveAttribute("href", "#epc-release");
      await expect(
        page.getByRole("progressbar", {
          name: "Component publication eligibility",
        }),
      ).toHaveAttribute("max", "2");
      await expect(
        page.getByRole("link", { name: "Review publication blockers" }),
      ).toHaveAttribute("href", "#epc-release");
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
      await page.getByRole("button", { name: "Edit hotspots" }).click();
      await page.getByRole("button", { name: "Nudge Right" }).click();
      await expect(
        page.getByText("Current position: 76.0%, 75.0%"),
      ).toBeVisible();
      await page.getByRole("button", { name: "Cancel hotspot edits" }).click();
      await page.getByRole("button", { name: "Edit hotspots" }).click();
      await expect(
        page.getByText("Current position: 75.0%, 75.0%"),
      ).toBeVisible();
      await page.getByRole("button", { name: "Nudge Down" }).click();
      await page
        .getByRole("button", { name: "Save hotspot positions" })
        .click();
      await expect(page.locator(".epc-panel").getByRole("status")).toHaveText(
        "Saved.",
      );
      const stored = (
        await db.query("SELECT items FROM epc_assemblies WHERE id=$1", [id])
      ).rows[0].items;
      expect(stored[1].points[0]).toEqual({ x: 75, y: 76 });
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
    const permission = "Fixture confirmed catalogue display licence";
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
    const extra = async (name: string, rights = "Internal testing") => {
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
          permission: rights,
        },
        org,
      );
      return { id: record.id, number, name };
    };
    const second = await extra(
      "Fixture second published component",
      permission,
    );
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
    const reviewPath = "/api/v1/workspace/review";
    await success(
      admin.c,
      reviewPath,
      { id: second.id, step: "submitted" },
      org,
    );
    await success(
      admin.c,
      reviewPath,
      { id: second.id, step: "under_review", reviewer: outsider.id },
      org,
    );
    await success(
      outsider.c,
      reviewPath,
      {
        id: second.id,
        step: "verified",
        evidence: "Disposable fixture independently reviewed",
      },
      otherOrg,
    );
    await success(
      admin.c,
      reviewPath,
      { id: second.id, step: "published" },
      org,
    );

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
    const reviewRevision = (
      await db.query(
        "SELECT updated_at::text AS revision FROM epc_assemblies WHERE id=$1",
        [id],
      )
    ).rows[0].revision;
    expect(
      (
        await post(
          admin.c,
          path,
          { ...release, releaseMode: "complete", revision: reviewRevision },
          org,
        )
      ).status(),
    ).toBe(409);
    expect((await outsider.c.get(publicPath)).status()).toBe(404);
    expect(
      (
        await post(admin.c, path, { ...release, revision: "stale" }, org)
      ).status(),
    ).toBe(409);
    await success(
      admin.c,
      path,
      { ...release, releaseMode: "eligible", revision: reviewRevision },
      org,
    );
    const customer = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    try {
      const page = await customer.newPage();
      await page.goto("/discover/?q=" + encodeURIComponent(number));
      await expect(
        page.getByRole("link", {
          name: "View 2D catalogue · Private fixture diagram",
        }),
      ).toHaveAttribute("href", publicPath + "?part=" + part);
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "share", {
          configurable: true,
          value: async (data: ShareData) => {
            sessionStorage.setItem("shared-part", JSON.stringify(data));
          },
        });
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: {
            writeText: async () => {
              throw new Error("Clipboard unavailable in fixture");
            },
          },
        });
      });
      await page.goto("/discover/" + part + "/");
      await page
        .getByRole("button", { name: "Share part", exact: true })
        .click();
      expect(
        await page.evaluate(() =>
          JSON.parse(sessionStorage.getItem("shared-part") ?? "{}"),
        ),
      ).toMatchObject({ url: origin + "/discover/" + part + "/" });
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
      // Simulate coincident positions without changing the saved diagram.
      const overlap = await page.addStyleTag({
        content:
          '.epc-marker[data-item="1"], .epc-marker[data-item="2"] {left:50% !important;top:50% !important;}',
      });
      await page.locator('.epc-marker[data-item="1"]').first().click();
      const chooser = page.getByRole("dialog", { name: "Choose a component" });
      await expect(chooser.getByText(/Fixture axle part/)).toBeVisible();
      await chooser.getByRole("button", { name: new RegExp("^2 · ") }).click();
      await expect(chooser).toBeHidden();
      await expect(page.locator("aside.epc-inspector .part-number")).toHaveText(
        second.number,
      );
      await overlap.evaluate((style) => style.parentNode?.removeChild(style));
      await page
        .getByRole("button", { name: "Item 2: " + second.name, exact: true })
        .click();
      await expect(
        page.getByRole("img", {
          name: "Magnified diagram region for " + second.name,
        }),
      ).toHaveAttribute("viewBox", "5 5 30 30");
      await expect(
        page.getByText("No approved individual component image yet."),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Show selected marker only" })
        .click();
      await expect(
        page.getByRole("button", { name: "Item 1: Fixture axle part" }),
      ).toHaveCount(0);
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
      await page
        .getByRole("button", { name: "Share part", exact: true })
        .click();
      expect(
        await page.evaluate(() =>
          JSON.parse(sessionStorage.getItem("shared-part") ?? "{}"),
        ),
      ).toMatchObject({
        url: origin + "/discover/" + second.id + "/",
        text: expect.stringContaining(second.name),
      });
      await page.getByRole("button", { name: "Copy product link" }).click();
      await expect(page.getByLabel("Public part link")).toHaveValue(
        origin + "/discover/" + second.id + "/",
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
    // New image evidence never changes the published part identity or mapping.
    const imageUpload = (
      rights: string,
      replace?: string,
      target = second.id,
    ) =>
      admin.c.post("/api/media", {
        headers: {
          origin,
          "content-type": "image/png",
          "x-organization": org,
          "x-part": target,
          ...(replace ? { "x-replace": replace } : {}),
          "x-view": "front",
          "x-source": "Disposable photograph fixture",
          "x-rights": rights,
        },
        data: Buffer.from(payload.image, "base64"),
      });
    const firstPhoto = await imageUpload(permission);
    expect(firstPhoto.status()).toBe(201);
    const firstPhotoId = (await firstPhoto.json()).id;
    const approvePath = "/api/v1/workspace/approve-media";
    expect((await outsider.c.get("/api/media/" + firstPhotoId)).status()).toBe(
      404,
    );
    expect(
      (await post(admin.c, approvePath, { id: firstPhotoId }, org)).status(),
    ).toBe(403);
    await success(outsider.c, approvePath, { id: firstPhotoId }, otherOrg);
    const secondPhoto = await imageUpload(permission);
    expect(secondPhoto.status()).toBe(201);
    const secondPhotoId = (await secondPhoto.json()).id;
    expect((await outsider.c.get("/api/media/" + secondPhotoId)).status()).toBe(
      404,
    );
    const photoContext = await browser.newContext({
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    });
    try {
      const page = await photoContext.newPage();
      const photoName = "Approved component image: " + second.name;
      const photoPage = publicPath + "?part=" + second.id;
      await page.goto(photoPage);
      await expect(page.getByRole("img", { name: photoName })).toHaveAttribute(
        "src",
        "/api/media/" + firstPhotoId,
      );
      await success(outsider.c, approvePath, { id: secondPhotoId }, otherOrg);
      await page.reload();
      await expect(page.getByRole("img", { name: photoName })).toHaveAttribute(
        "src",
        "/api/media/" + secondPhotoId,
      );
      await page
        .getByRole("button", { name: "Expand photo · " + second.name })
        .click();
      const viewer = page.getByRole("dialog", {
        name: "Photo viewer · " + second.name,
      });
      await viewer.getByRole("button", { name: "Enlarge photo" }).click();
      await expect(viewer).toContainText("150%");
      const touch = await photoContext.newCDPSession(page);
      await touch.send("Emulation.setTouchEmulationEnabled", {
        enabled: true,
        maxTouchPoints: 5,
      });
      await expect(viewer).toHaveCSS("width", "390px");
      await expect(viewer).toHaveCSS("height", "844px");
      const fingers = (spread: number) => [
        { x: 190 - spread, y: 400, id: 1 },
        { x: 190 + spread, y: 400, id: 2 },
      ];
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: fingers(40),
      });
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: fingers(80),
      });
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await expect(viewer).toContainText("300%");
      await page.keyboard.press("Escape");
      await expect(viewer).toBeHidden();
      await expect(page.getByLabel("Other approved images")).toBeVisible();
      await page.getByLabel("Other approved images").selectOption(firstPhotoId);
      await expect(page.getByRole("img", { name: photoName })).toHaveAttribute(
        "src",
        "/api/media/" + firstPhotoId,
      );
      await page.getByRole("button", { name: "Show source crop" }).click();
      await expect(
        page.getByRole("img", {
          name: "Magnified diagram region for " + second.name,
        }),
      ).toBeVisible();
    } finally {
      await photoContext.close();
    }
    const requestPath = "/api/v1/workspace/request-photo";
    const decisionPath = "/api/v1/workspace/decide-photo";
    const requestChange = async (operation: string) =>
      (
        await success(
          admin.c,
          requestPath,
          { id: firstPhotoId, operation, reason: "Review fixture" },
          org,
        )
      ).id;
    const decide = (id: string, decision = "approve") =>
      success(outsider.c, decisionPath, { id, decision }, otherOrg);
    const publicPhoto = async (id: string) =>
      (await outsider.c.get("/api/media/" + id)).status();
    expect(
      (
        await post(
          outsider.c,
          requestPath,
          { id: firstPhotoId, operation: "remove", reason: "Wrong tenant" },
          otherOrg,
        )
      ).status(),
    ).toBe(404);
    const primary = await requestChange("primary");
    expect(
      (
        await post(
          admin.c,
          decisionPath,
          { id: primary, decision: "approve" },
          org,
        )
      ).status(),
    ).toBe(403);
    await decide(primary);
    expect(
      (
        await db.query("SELECT is_primary FROM part_media WHERE id=$1", [
          firstPhotoId,
        ])
      ).rows[0].is_primary,
    ).toBe(true);
    await decide(await requestChange("remove"), "reject");
    const removal = await requestChange("remove");
    expect(await publicPhoto(firstPhotoId)).toBe(200);
    await decide(removal);
    expect(await publicPhoto(firstPhotoId)).toBe(404);
    expect(
      (
        await outsider.c.get("/api/media/" + firstPhotoId + "?thumb=1")
      ).status(),
    ).toBe(404);
    await decide(await requestChange("restore"));
    expect(await publicPhoto(firstPhotoId)).toBe(200);
    const photoUploadResult = await imageUpload(permission, firstPhotoId);
    expect(photoUploadResult.status()).toBe(201);
    const nextId = (await photoUploadResult.json()).id;
    expect(
      (await post(outsider.c, approvePath, { id: nextId }, otherOrg)).status(),
    ).toBe(403);
    expect(await publicPhoto(nextId)).toBe(404);
    await decide(
      (
        await db.query("SELECT id FROM photo_changes WHERE replacement=$1", [
          nextId,
        ])
      ).rows[0].id,
    );
    expect(await publicPhoto(nextId)).toBe(200);
    expect(await publicPhoto(firstPhotoId)).toBe(404);
    expect(
      (
        await db.query(
          "SELECT count(*) FROM audit_logs WHERE subject=$1 AND action='approve-photo-remove'",
          [firstPhotoId],
        )
      ).rows[0].count,
    ).toBe("1");
    const assignPath = "/api/v1/workspace/assign-photo-reviewer";
    // A published part without a reviewer can receive a private admin draft.
    const sample = await extra("Draft photo fixture", permission);
    await publish(sample.id);
    const single = await success(
      admin.c,
      path,
      {
        ...payload,
        title: "Draft photo pilot",
        items: [{ ...items[0], name: sample.name, number: sample.number }],
      },
      org,
    );
    const draftContext = await browser.newContext({
      storageState: await admin.c.storageState(),
      viewport: { width: 390, height: 844 },
    });
    try {
      const page = await draftContext.newPage();
      await page.goto("/admin/epc/?org=" + org + "&assembly=" + single.id);
      const panel = page.getByRole("region", {
        name: "Component image management",
      });
      const draftButton = (name: string) =>
        panel.getByRole("button", { name, exact: true });
      const save = async (replace: boolean) => {
        await draftButton(replace ? "Replace draft" : "Upload").click();
        await panel.getByLabel(/Authorized image/).setInputFiles({
          name: sample.number + ".png",
          mimeType: "image/png",
          buffer: Buffer.from(payload.image, "base64"),
        });
        await panel
          .getByLabel("Source attribution")
          .fill(replace ? "Replacement fixture" : "First fixture");
        await panel.getByLabel("Display licence").fill(permission);
        await draftButton(
          replace ? "Replace private draft" : "Save private draft",
        ).click();
        await expect(
          panel.getByText(
            "Source: " + (replace ? "Replacement fixture" : "First fixture"),
            { exact: true },
          ),
        ).toBeVisible();
        const photo = (
          await db.query(
            "SELECT id,approved_at FROM part_media WHERE part_id=$1 AND removed_at IS NULL",
            [sample.id],
          )
        ).rows;
        expect(photo).toHaveLength(1);
        expect(photo[0].approved_at).toBeNull();
        expect(await publicPhoto(photo[0].id)).toBe(404);
        return photo[0].id;
      };
      const first = await save(false);
      const next = await save(true);
      expect(next).not.toBe(first);
      const draftPath = "/api/v1/workspace/manage-photo-draft";
      expect(
        (
          await post(
            outsider.c,
            draftPath,
            { id: next, part: sample.id, operation: "remove" },
            otherOrg,
          )
        ).status(),
      ).toBe(409);
      expect(
        (
          await post(
            admin.c,
            draftPath,
            { id: secondPhotoId, part: second.id, operation: "remove" },
            org,
          )
        ).status(),
      ).toBe(409);
      expect(
        (await post(admin.c, approvePath, { id: next }, org)).status(),
      ).toBe(403);
      expect(
        (await post(outsider.c, approvePath, { id: next }, otherOrg)).status(),
      ).toBe(403);
      await draftButton("Remove draft").click();
      await expect(draftButton("Restore draft")).toBeVisible();
      await draftButton("Restore draft").click();
      await expect(draftButton("Replace draft")).toBeVisible();
      expect(await publicPhoto(next)).toBe(404);
      await success(
        admin.c,
        "/api/v1/workspace/assign-photo-reviewer",
        { id: sample.id, reviewer: outsider.id },
        org,
      );
      expect(
        (await post(outsider.c, approvePath, { id: first }, otherOrg)).status(),
      ).toBe(403);
      await success(outsider.c, approvePath, { id: next }, otherOrg);
      expect(await publicPhoto(next)).toBe(200);
    } finally {
      await draftContext.close();
    }
    expect(
      (
        await post(admin.c, assignPath, { id: part, reviewer: admin.id }, org)
      ).status(),
    ).toBe(409);
    await success(
      admin.c,
      assignPath,
      { id: part, reviewer: outsider.id },
      org,
    );
    expect(
      (await db.query("SELECT reviewer FROM parts WHERE id=$1", [part])).rows[0]
        .reviewer,
    ).toBeNull();
    const directPhoto = await imageUpload(permission, undefined, part);
    expect(directPhoto.status()).toBe(201);
    const directId = (await directPhoto.json()).id;
    await success(outsider.c, approvePath, { id: directId }, otherOrg);
    expect(await publicPhoto(directId)).toBe(200);
    const photoAdmin = await browser.newContext({
      storageState: await admin.c.storageState(),
      viewport: { width: 390, height: 844 },
    });
    try {
      const page = await photoAdmin.newPage();
      await page.goto("/admin/epc/?org=" + org + "&assembly=" + id);
      const coverage = page.getByRole("region", {
        name: "Component photo coverage",
      });
      await coverage.getByText("Bulk upload by part number").click();
      const input = {
        name: second.number + ".png",
        mimeType: "image/png",
        buffer: Buffer.from(payload.image, "base64"),
      };
      await coverage
        .getByLabel("Choose component photos")
        .setInputFiles([
          input,
          { ...input, name: number + ".png" },
          { ...input, name: "unmatched.png" },
        ]);
      await expect(coverage.getByText(/Ambiguous match/)).toBeVisible();
      await expect(coverage.getByText(/No exact printed number/)).toBeVisible();
      await expect(
        coverage.getByRole("button", { name: "Submit 1 matched photos" }),
      ).toBeVisible();
      await coverage.getByLabel("I checked this part and image").check();
      await coverage
        .getByLabel("Source for all matched images")
        .fill("Disposable bulk fixture");
      await coverage
        .getByLabel("Display licence for all matched images")
        .fill(permission);
      const uploaded = page.waitForResponse(
        (r) =>
          r.url().endsWith("/api/media") && r.request().method() === "POST",
      );
      await coverage
        .getByRole("button", { name: "Submit 1 matched photos" })
        .click();
      expect((await uploaded).status()).toBe(201);
      const batchRows = await db.query(
        "SELECT id,part_id FROM part_media WHERE owner_org=$1 AND attribution='Disposable bulk fixture'",
        [org],
      );
      expect(batchRows.rows).toHaveLength(1);
      expect(batchRows.rows[0].part_id).toBe(second.id);
      const uploadedId = batchRows.rows[0].id;
      await expect(
        coverage.getByText("Sent for approval", { exact: true }),
      ).toBeVisible();
      expect(await publicPhoto(uploadedId)).toBe(404);
      await success(outsider.c, approvePath, { id: uploadedId }, otherOrg);
      expect(await publicPhoto(uploadedId)).toBe(200);
      await page
        .getByRole("button", { name: "Item 2: " + second.name, exact: true })
        .click();
      const panel = page.getByRole("region", {
        name: "Component image management",
      });
      await panel.getByRole("button", { name: "Replace", exact: true }).click();
      await panel.getByLabel("Use phone camera").check();
      const camera = panel.getByLabel(/Authorized image/);
      await expect(camera).toHaveAttribute("capture", "environment");
      await camera.setInputFiles(input);
      await expect(panel.getByText("Before · current")).toBeVisible();
      await expect(panel.getByText("After · proposed")).toBeVisible();
      await panel
        .getByLabel("View image history and angles")
        .selectOption(firstPhotoId);
      await expect(
        panel.getByRole("button", { name: "Restore", exact: true }),
      ).toBeVisible();
    } finally {
      await photoAdmin.close();
    }
    const privatePhoto = await imageUpload("Internal testing");
    expect(privatePhoto.status()).toBe(201);
    expect(
      (
        await post(
          outsider.c,
          approvePath,
          { id: (await privatePhoto.json()).id },
          otherOrg,
        )
      ).status(),
    ).toBe(409);
    // Replacement preserves identities, withdraws release and is tenant scoped.
    const revision = (
      await db.query(
        "SELECT updated_at::text AS revision FROM epc_assemblies WHERE id=$1",
        [id],
      )
    ).rows[0].revision;
    const replacement = {
      operation: "replace-image",
      id,
      revision,
      source: "Original replacement fixture",
      rights: "Internal testing",
      confirmPrivate: true,
      confirmation: "REPLACE",
      image: payload.image,
      mappings: expanded.map((i) => ({
        item: i.item,
        points: i.points,
        region: { x: 10, y: 10, width: 15, height: 20 },
      })),
    };
    expect((await post(outsider.c, path, replacement, otherOrg)).status()).toBe(
      404,
    );
    expect(
      (
        await post(
          admin.c,
          path,
          { ...replacement, mappings: replacement.mappings.slice(1) },
          org,
        )
      ).status(),
    ).toBe(400);
    expect(
      (
        await post(admin.c, path, { ...replacement, revision: "stale" }, org)
      ).status(),
    ).toBe(409);
    expect(
      (
        await post(
          admin.c,
          path,
          {
            ...replacement,
            mappings: replacement.mappings.map((m) => ({
              ...m,
              region: { x: 95, y: 10, width: 15, height: 20 },
            })),
          },
          org,
        )
      ).status(),
    ).toBe(400);
    expect((await outsider.c.get(publicPath)).status()).toBe(200);
    await success(
      admin.c,
      hdPath,
      { ...replacement, image: hdPayload.image },
      org,
    );
    expect((await outsider.c.get(publicPath)).status()).toBe(404);
    const replaced = (
      await db.query(
        "SELECT items,source,published_at FROM epc_assemblies WHERE id=$1",
        [id],
      )
    ).rows[0];
    expect(replaced.source).toBe("Original replacement fixture");
    expect(replaced.published_at).toBeNull();
    expect(
      replaced.items.map(
        ({
          region,
          ...item
        }: (typeof expanded)[number] & { region?: unknown }) => {
          expect(region).toEqual({ x: 10, y: 10, width: 15, height: 20 });
          return item;
        },
      ),
    ).toEqual(expanded);
    await success(admin.c, path, release, org);
    const projected = (
      await db.query("SELECT items FROM epc_customer_assembly($1)", [id])
    ).rows[0].items;
    expect(projected).toHaveLength(3);
    expect(
      projected.every((i: { region?: unknown }) => i.region != null),
    ).toBeTruthy();
    const mappedCustomer = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    try {
      const page = await mappedCustomer.newPage();
      await page.goto(publicPath);
      await page.getByRole("button", { name: "Show source crop" }).click();
      await expect(
        page.getByRole("img", {
          name: "Magnified diagram region for Fixture axle part",
        }),
      ).toHaveAttribute("viewBox", "10 10 15 20");
      await expect(
        page.getByText(/Administrator-mapped component region/),
      ).toBeVisible();
    } finally {
      await mappedCustomer.close();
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
    const deletionRevision = async () =>
      (
        await db.query(
          "SELECT updated_at::text AS revision FROM epc_assemblies WHERE id=$1",
          [id],
        )
      ).rows[0].revision;
    const deletion = {
      operation: "delete-archived",
      id,
      confirmation: "DELETE",
      revision: await deletionRevision(),
    };
    expect((await post(admin.c, path, deletion, org)).status()).toBe(409);
    await success(admin.c, path, { operation: "archive", id }, org);
    deletion.revision = await deletionRevision();
    expect((await post(outsider.c, path, deletion, otherOrg)).status()).toBe(
      404,
    );
    expect(
      (
        await post(admin.c, path, { ...deletion, confirmation: "NO" }, org)
      ).status(),
    ).toBe(400);
    expect(
      (
        await post(admin.c, path, { ...deletion, revision: "stale" }, org)
      ).status(),
    ).toBe(409);
    await success(admin.c, path, deletion, org);
    expect(
      (await db.query("SELECT id FROM epc_assemblies WHERE id=$1", [id]))
        .rowCount,
    ).toBe(0);
    expect(
      (await db.query("SELECT id FROM parts WHERE id=$1", [part])).rowCount,
    ).toBe(1);
    expect((await outsider.c.get(publicPath)).status()).toBe(404);
  } finally {
    await Promise.all([admin.c.dispose(), outsider.c.dispose()]);
    await db.end();
  }
});

test("replacement draft saves zero markers and resumes privately", async ({
  playwright,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120000);
  const url = new URL(process.env.MIGRATION_DATABASE_URL!);
  if (url.hostname !== "127.0.0.1" || url.pathname !== "/partsai_test")
    throw Error("Disposable database required");
  const db = new pg.Client({ connectionString: url.href });
  const admin = await account(playwright, "Draft mapping administrator");
  const outsider = await account(playwright, "Draft mapping outsider");
  await db.connect();
  try {
    const org = (
      await success(admin.c, "/api/v1/organizations", {
        kind: "workshop",
        name: "Mapping " + randomUUID(),
        region: "Fixture",
      })
    ).id;
    const otherOrg = (
      await success(outsider.c, "/api/v1/organizations", {
        kind: "workshop",
        name: "Other mapping " + randomUUID(),
        region: "Fixture",
      })
    ).id;
    await db.query(
      "INSERT INTO platform_roles(user_id,role) VALUES($1,'admin'),($2,'admin')",
      [admin.id, outsider.id],
    );
    const manufacturer = (
      await success(
        admin.c,
        "/api/v1/workspace/manufacturer",
        { name: "Mapping fixture " + randomUUID() },
        org,
      )
    ).id;
    const image = await sharp({
      create: {
        width: 120,
        height: 100,
        channels: 3,
        background: "white",
      },
    })
      .png()
      .toBuffer();
    const items = [
      {
        item: "1",
        number: "FIXTURE-1",
        name: "Fixture component",
        quantity: 2,
        wear: false,
        points: [{ x: 20, y: 30 }],
        note: "",
      },
      {
        item: "2",
        number: "FIXTURE-2",
        name: "Fixture component two",
        quantity: 1,
        wear: false,
        points: [{ x: 50, y: 60 }],
        note: "",
      },
    ];
    const path = "/api/v1/workspace/epc";
    const hdPath = "/api/epc/image";
    const id = (
      await success(
        admin.c,
        path,
        {
          operation: "import",
          manufacturer,
          title: "Resumable fixture",
          source: "Original fixture",
          rights: "Internal testing",
          confirmPrivate: true,
          image: image.toString("base64"),
          items,
        },
        org,
      )
    ).id;
    const row = async () =>
      (
        await db.query(
          "SELECT items,source,updated_at::text AS revision,replacement_data,published_at FROM epc_assemblies WHERE id=$1",
          [id],
        )
      ).rows[0];
    const original = await row();
    const draft = {
      operation: "save-replacement-draft",
      id,
      revision: original.revision,
      source: "Replacement fixture",
      rights: "Internal testing",
      confirmPrivate: true,
      confirmation: "REPLACE",
      mappings: items.map((i) => ({ item: i.item, points: [null] })),
    };
    expect(
      (
        await post(
          outsider.c,
          hdPath,
          { ...draft, image: image.toString("base64") },
          otherOrg,
        )
      ).status(),
    ).toBe(404);
    await success(
      admin.c,
      hdPath,
      { ...draft, image: image.toString("base64") },
      org,
    );
    const saved = await row();
    expect(saved.items).toEqual(original.items);
    expect(saved.source).toBe(original.source);
    expect(saved.replacement_data.mappings).toEqual(draft.mappings);
    expect(saved.published_at).toBeNull();
    expect(
      (
        await post(
          admin.c,
          path,
          {
            operation: "publish",
            id,
            confirmation: "PUBLISH",
            attribution: "Fixture",
            permission: "Fixture licence reference",
          },
          org,
        )
      ).status(),
    ).toBe(409);
    expect(
      (
        await post(
          admin.c,
          hdPath,
          {
            ...draft,
            revision: saved.revision,
            operation: "finish-replacement-draft",
            reviewed: true,
          },
          org,
        )
      ).status(),
    ).toBe(400);
    const partial = [
      { item: "1", points: [{ x: 25, y: 35 }] },
      { item: "2", points: [null] },
    ];
    await success(
      admin.c,
      hdPath,
      { ...draft, revision: saved.revision, mappings: partial },
      org,
    );
    const resumed = await row();
    expect(resumed.replacement_data.mappings).toEqual(partial);
    const context = await browser.newContext({
      storageState: await admin.c.storageState(),
      viewport: { width: 390, height: 844 },
    });
    try {
      const page = await context.newPage();
      await page.goto("/admin/epc/?org=" + org + "&assembly=" + id);
      await expect(
        page.getByRole("link", { name: "Continue mapping", exact: true }),
      ).toHaveAttribute("href", /step=map#epc-map$/);
      await expect(page.locator("#epc-map")).toHaveAttribute("open", "");
      await expect(page.getByText(/Saved private draft loaded/)).toBeVisible();
      await expect(page.getByText(/1 of 2 markers placed/)).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Complete replacement privately" }),
      ).toBeDisabled();
      await expect(
        page.getByRole("button", { name: "Save private draft" }),
      ).toBeEnabled();
      await expect(
        page.getByRole("button", { name: "Release customer assembly" }),
      ).toHaveCount(0);
      await page
        .getByRole("button", { name: "Jump to next unplaced marker" })
        .click();
      await expect(page.getByLabel("Component to map")).toHaveValue("1");
      const surface = page.getByRole("button", {
        name: "Map position on replacement image",
      });
      const image = page.getByAltText("Replacement diagram preview");
      await expect(image).toBeVisible();
      const imageBox = await image.boundingBox();
      const surfaceBox = await surface.boundingBox();
      expect(imageBox).not.toBeNull();
      expect(surfaceBox).not.toBeNull();
      expect(surfaceBox!.width).toBeCloseTo(imageBox!.width, 0);
      expect(surfaceBox!.height).toBeCloseTo(imageBox!.height, 0);
      await surface.click({
        position: {
          x: surfaceBox!.width * 0.8,
          y: surfaceBox!.height * 0.8,
        },
      });
      await expect(page.getByText(/2 of 2 markers placed/)).toBeVisible();
      await expect(page.getByText(/Reference 2 placed/).first()).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Correct marker 1 (1)" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Complete replacement privately" }),
      ).toBeEnabled();
    } finally {
      await context.close();
    }
    await success(
      admin.c,
      hdPath,
      {
        ...draft,
        revision: resumed.revision,
        operation: "finish-replacement-draft",
        reviewed: true,
        mappings: [partial[0], { item: "2", points: [{ x: 70, y: 80 }] }],
      },
      org,
    );
    const finished = await row();
    expect(finished.replacement_data).toBeNull();
    expect(finished.published_at).toBeNull();
    expect(finished.source).toBe("Replacement fixture");
    await success(
      admin.c,
      hdPath,
      {
        ...draft,
        revision: finished.revision,
        image: image.toString("base64"),
      },
      org,
    );
    const pending = await row();
    const discard = {
      operation: "discard-replacement-draft",
      id,
      revision: pending.revision,
      confirmation: "DISCARD",
    };
    expect((await post(outsider.c, path, discard, otherOrg)).status()).toBe(
      404,
    );
    expect(
      (
        await post(admin.c, path, { ...discard, confirmation: "NO" }, org)
      ).status(),
    ).toBe(400);
    expect(
      (
        await post(admin.c, path, { ...discard, revision: "stale" }, org)
      ).status(),
    ).toBe(409);
    await success(admin.c, path, discard, org);
    const discarded = await row();
    expect(discarded.replacement_data).toBeNull();
    expect(discarded.published_at).toBeNull();
    expect(discarded.items).toEqual(finished.items);
    expect(discarded.source).toBe(finished.source);
    expect(finished.items.map((i: { points: unknown }) => i.points)).toEqual([
      [{ x: 25, y: 35 }],
      [{ x: 70, y: 80 }],
    ]);
  } finally {
    await Promise.all([admin.c.dispose(), outsider.c.dispose()]);
    await db.end();
  }
});
