import { test, expect, type APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import pg from "pg";
test("independent identities, governed import, supplier matching and idempotent award", async ({
  playwright,
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "One database workflow per run");
  test.setTimeout(90000);
  const url = new URL(process.env.MIGRATION_DATABASE_URL!);
  if (
    !["127.0.0.1", "localhost"].includes(url.hostname) ||
    url.pathname !== "/partsai_test"
  )
    throw Error("Disposable local test database required");
  const owner = new pg.Client({ connectionString: url.href });
  await owner.connect();
  const nonce = randomUUID().slice(0, 8),
    baseURL = "http://127.0.0.1:4173",
    sessions: APIRequestContext[] = [];
  async function send(
    c: APIRequestContext,
    path: string,
    data: unknown,
    org = "",
  ) {
    return c.post(path, {
      headers: { origin: baseURL, "x-organization": org },
      data,
    });
  }
  async function ok(
    c: APIRequestContext,
    path: string,
    data: unknown,
    org = "",
  ) {
    let response = await send(c, path, data, org);
    if (response.status() === 429 && path.startsWith("/api/auth/")) {
      await new Promise((resolve) => setTimeout(resolve, 11000));
      response = await send(c, path, data, org);
    }
    expect(
      response.ok(),
      path +
        " " +
        response.status() +
        " " +
        response.url() +
        " " +
        (await response.text()),
    ).toBeTruthy();
    return response.json();
  }
  async function actor(kind: string, tag: string) {
    const c = await playwright.request.newContext({ baseURL });
    sessions.push(c);
    const email = nonce + "-" + tag + "@example.invalid",
      password = "Disposable-demo-pass-14!";
    const registration = await ok(c, "/api/auth/sign-up/email", {
      email,
      name: "Fixture " + tag,
      password,
    });
    const signout = await send(c, "/api/auth/sign-out", {});
    expect(signout.ok()).toBe(true);
    expect((await c.get("/api/v1/organizations")).status()).toBe(401);
    await ok(c, "/api/auth/sign-in/email", { email, password });
    const { id } = await ok(c, "/api/v1/organizations", {
      name: "Fixture " + tag,
      kind,
      region: "Fixture Region",
    });
    return {
      c,
      org: id,
      user: registration.user.id,
      act: (op: string, data: unknown) =>
        ok(c, "/api/v1/workspace/" + op, data, id),
    };
  }
  try {
    const admin = await actor("workshop", "admin"),
      expert = await actor("workshop", "expert"),
      seller = await actor("supplier", "seller"),
      other = await actor("supplier", "other");
    await owner.query(
      "INSERT INTO platform_roles(user_id,role) VALUES($1,'admin'),($2,'verifier')",
      [admin.user, expert.user],
    );
    expect(
      (
        await send(
          seller.c,
          "/api/v1/workspace/manufacturer",
          { name: "Denied" },
          seller.org,
        )
      ).status(),
    ).toBe(403);
    expect(
      (
        await seller.c.get("/api/v1/workspace", {
          headers: { "x-organization": admin.org },
        })
      ).status(),
    ).toBe(403);
    const make = "Fixture " + nonce;
    const m = await admin.act("manufacturer", { name: make });
    await admin.act("vehicle", { name: "Fixture vehicle", manufacturer: m.id });
    const row = {
      manufacturer: make,
      category: "Brake drums",
      original_part_number: "00-DEMO-" + nonce,
      product_name: "Fixture drum " + nonce,
      source_owner: "Test fixture",
      document_reference: "Fictional p.1",
      permission_scope: "Test database only",
      alias: "ব্রেক ড্রাম",
    };
    const queued = await seller.act("import", {
      rows: [row, { ...row, manufacturer: "Missing fixture" }],
    });
    const again = await seller.act("import", {
      rows: [row, { ...row, manufacturer: "Missing fixture" }],
    });
    expect(queued.id).toBe(again.id);
    await seller.act("process-import", { id: queued.id });
    await seller.act("process-import", { id: queued.id });
    const snap = await (
      await seller.c.get("/api/v1/workspace", {
        headers: { "x-organization": seller.org },
      })
    ).json();
    expect(snap.jobs[0].drafts).toBe("1");
    expect(snap.jobs[0].errors).toBe("1");
    const part = snap.parts[0].id;
    expect(snap.errors[0].correction.manufacturer).toBe("Missing fixture");
    const corrected = {
      ...row,
      original_part_number: "00-FIX-" + nonce,
      id: queued.id,
      row_no: 2,
    };
    expect(
      (
        await send(
          other.c,
          "/api/v1/workspace/retry-import-row",
          corrected,
          other.org,
        )
      ).status(),
    ).toBe(404);
    expect(
      (
        await send(
          seller.c,
          "/api/v1/workspace/retry-import-row",
          { ...corrected, row_no: 1 },
          seller.org,
        )
      ).status(),
    ).toBe(409);
    await seller.act("retry-import-row", corrected);
    await seller.act("process-import", { id: queued.id });
    const repaired = await (
      await seller.c.get("/api/v1/workspace", {
        headers: { "x-organization": seller.org },
      })
    ).json();
    expect(repaired.jobs[0].drafts).toBe("2");
    expect(repaired.jobs[0].errors).toBe("0");
    expect(repaired.errors).toHaveLength(0);
    expect((await seller.c.get("/api/v1/parts/" + part)).status()).toBe(404);
    await seller.act("review", { id: part, step: "submitted" });
    await admin.act("review", {
      id: part,
      step: "under_review",
      reviewer: expert.user,
    });
    expect(
      (
        await send(
          admin.c,
          "/api/v1/workspace/review",
          { id: part, step: "verified", evidence: "Unassigned" },
          admin.org,
        )
      ).status(),
    ).toBe(403);
    await expert.act("review", {
      id: part,
      step: "verified",
      evidence: "Checked fictional identity and permission",
    });
    await admin.act("review", { id: part, step: "published" });
    const found = await (
      await seller.c.get(
        "/api/v1/parts/search?q=" +
          encodeURIComponent(row.original_part_number),
      )
    ).json();
    expect(found[0].id).toBe(part);
    for (const s of [seller, other]) {
      await s.act("supplier-profile", {
        reference: "Fixture evidence",
        contact: "Fixture contact",
      });
      await admin.act("approve-supplier", { id: s.org });
      await s.act("listing", { part, stock: 10, price: 10000 });
    }
    // Exercise the existing supplier stock form with human-facing INR values.
    const sellerContext = await page
      .context()
      .browser()!
      .newContext({
        baseURL,
        storageState: await seller.c.storageState(),
      });
    try {
      const stockPage = await sellerContext.newPage();
      await stockPage.goto("/operations/?org=" + seller.org + "&section=stock");
      const stock = stockPage.locator("#stock");
      await stock
        .getByLabel("Search by part number or name")
        .fill(row.original_part_number);
      await stock.getByRole("button", { name: "Find matches" }).click();
      await stock.getByLabel("Selected part").selectOption(part);
      await stock.getByLabel("Available quantity").fill("10");
      await stock.getByLabel("Unit price (₹)").fill("100.25");
      const saved = stockPage.waitForResponse(
        (response) =>
          response.url().endsWith("/api/v1/workspace/listing") &&
          response.request().method() === "POST",
      );
      await stock.getByRole("button", { name: "Save listing" }).click();
      expect((await saved).ok()).toBe(true);
      const listing = await owner.query(
        "SELECT unit_paise,stock FROM listings WHERE supplier=$1 AND part_id=$2",
        [seller.org, part],
      );
      expect(Number(listing.rows[0].unit_paise)).toBe(10025);
      expect(Number(listing.rows[0].stock)).toBe(10);
      await seller.act("listing", { part, stock: 10, price: 10000 });
    } finally {
      await sellerContext.close();
    }
    const directory = await playwright.request.newContext({ baseURL });
    try {
      await page.goto("/discover/?camera=1");
      await page
        .getByLabel("Confirm part markings")
        .fill(row.original_part_number);
      await page.getByRole("button", { name: "Find matching parts" }).click();
      const match = page
        .locator(".capture-matches article")
        .filter({ hasText: row.original_part_number });
      await match
        .getByRole("button", { name: "Show matching suppliers" })
        .click();
      await expect(
        match.locator("li").filter({ hasText: "Fixture seller" }),
      ).toContainText("Supplier-reported available");
      await expect(match).not.toContainText("Fixture contact");
      const response = await directory.get("/suppliers/?part=" + part);
      expect(response.status()).toBe(200);
      const html = await response.text();
      expect(html).toContain("Fixture seller");
      expect(html).toContain("Supplier-reported available");
      expect(html).not.toContain("Fixture contact");
      const product = await directory.get("/discover/" + part + "/");
      expect(product.status()).toBe(200);
      const productHtml = await product.text();
      expect(productHtml).toContain("Verified suppliers for this part");
      expect(productHtml).toContain("Fixture seller");
      expect(productHtml).not.toContain("Fixture contact");
      const wrongRegion = await directory.get(
        "/suppliers/?part=" + part + "&region=Unknown",
      );
      expect(await wrongRegion.text()).toContain(
        "No reviewed supplier listing matches these filters.",
      );
      expect(
        (
          await directory.get(
            "/suppliers/?part=00000000-0000-4000-8000-000000000000",
          )
        ).status(),
      ).toBe(404);
    } finally {
      await directory.dispose();
    }
    const rfq = await admin.act("rfq", {
      part,
      quantity: 2,
      region: "Fixture Region",
    });
    const quote = await seller.act("quote", {
      rfq: rfq.id,
      unit: 10000,
      quantity: 5,
      tax: 1800,
      shipping: 500,
      valid: "2099-12-01",
      days: 2,
      warranty: "Fixture",
      terms: "Pay direct",
    });
    const competing = await (
      await other.c.get("/api/v1/rfqs/" + rfq.id + "/quotes", {
        headers: { "x-organization": other.org },
      })
    ).json();
    expect(competing).toEqual([]);
    const comparison = await (
      await admin.c.get("/api/v1/rfqs/" + rfq.id + "/quotes", {
        headers: { "x-organization": admin.org },
      })
    ).json();
    expect(comparison[0].total_paise).toBe("24100");
    const [a, b] = await Promise.all([
      admin.act("accept", { id: quote.id }),
      admin.act("accept", { id: quote.id }),
    ]);
    expect(a.id).toBe(b.id);
    expect(
      (
        await other.c.get("/api/v1/orders/" + a.id, {
          headers: { "x-organization": other.org },
        })
      ).status(),
    ).toBe(404);
    for (const status of ["processing", "dispatched", "delivered"])
      await seller.act("order-status", { id: a.id, status });
    await admin.act("order-status", { id: a.id, status: "received" });
    const order = await (
      await admin.c.get("/api/v1/orders/" + a.id, {
        headers: { "x-organization": admin.org },
      })
    ).json();
    expect(order.status).toBe("received");
    await owner.query("UPDATE users SET suspended=true WHERE id=$1", [
      seller.user,
    ]);
    expect((await seller.c.get("/api/v1/organizations")).status()).toBe(401);
  } finally {
    await owner.end();
    await Promise.all(sessions.map((c) => c.dispose()));
  }
});
