import { test, expect } from "@playwright/test";
import { account, success, post } from "../support/pilot";
import pg from "pg";
import { randomUUID } from "node:crypto";

test("service proposals stay private to the requesting owner and Super Admin", async ({
  playwright,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120000);
  const url = new URL(process.env.MIGRATION_DATABASE_URL!);
  if (url.hostname !== "127.0.0.1" || url.pathname !== "/partsai_test")
    throw Error("Disposable local database required");
  const db = new pg.Client({ connectionString: url.href });
  const admin = await account(playwright, "Commercial admin");
  const buyer = await account(playwright, "Commercial buyer");
  const other = await account(playwright, "Commercial outsider");
  const actors = [admin, buyer, other];
  const contexts = [];
  await db.connect();
  try {
    const [a, b, o] = await Promise.all(
      actors.map(
        async (actor) =>
          (
            await success(actor.c, "/api/v1/organizations", {
              kind: "workshop",
              name: "Test " + randomUUID(),
              region: "Fixture",
            })
          ).id as string,
      ),
    );
    await db.query(
      "INSERT INTO platform_roles(user_id,role) VALUES($1,'admin')",
      [admin.id],
    );
    await db.query(
      "INSERT INTO organization_memberships(user_id,org_id,role) VALUES($1,$2,'readonly')",
      [other.id, b],
    );
    const owner = await browser.newContext({
      storageState: await buyer.c.storageState(),
      viewport: { width: 360, height: 800 },
    });
    contexts.push(owner);
    const page = await owner.newPage();
    await page.goto("/services/?org=" + b);
    const brief = "Authorized catalogue " + randomUUID();
    const form = page.locator("section").filter({
      has: page.getByRole("heading", {
        name: "Catalogue digitisation",
        exact: true,
      }),
    });
    await form.getByLabel("Scope of work").fill(brief);
    await form.getByRole("button", { name: "Request proposal" }).click();
    await expect(page.getByText(brief, { exact: true })).toBeVisible();
    const data = { service: "digitisation", brief };
    const id = (
      await success(buyer.c, "/api/v1/workspace/request-service", data, b)
    ).id;
    expect(
      (await success(buyer.c, "/api/v1/workspace/request-service", data, b)).id,
    ).toBe(id);
    expect(
      (
        await post(other.c, "/api/v1/workspace/request-service", data, b)
      ).status(),
    ).toBe(403);
    expect(
      (
        await post(
          buyer.c,
          "/api/v1/workspace/quote-service",
          { id, fee: "700.50", proposal: "Private scope" },
          b,
        )
      ).status(),
    ).toBe(403);
    const outsider = await browser.newContext({
      storageState: await other.c.storageState(),
    });
    contexts.push(outsider);
    const outside = await outsider.newPage();
    await outside.goto("/services/?org=" + o);
    await expect(outside.getByText(brief)).toHaveCount(0);
    await outside.goto("/admin/enquiries/?org=" + o);
    await expect(outside.getByRole("heading", { name: "404" })).toBeVisible();
    const management = await browser.newContext({
      storageState: await admin.c.storageState(),
    });
    contexts.push(management);
    const manager = await management.newPage();
    await manager.goto("/admin/enquiries/?org=" + a);
    const card = manager.locator("article").filter({ hasText: brief });
    await card.getByLabel("Proposed fee (INR)").fill("700.50");
    await card.getByLabel("Deliverables and terms").fill("Private scope");
    await card.getByRole("button", { name: "Send proposal" }).click();
    await expect(card).toHaveCount(0);
    await page.reload();
    await expect(
      page.getByText("Proposed fee ₹700.50 · Private scope"),
    ).toBeVisible();
    await success(admin.c, "/api/v1/workspace/close-service", { id }, a);
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Catalogue digitisation · closed" }),
    ).toBeVisible();
    expect(
      (
        await db.query(
          "SELECT count(*)::int n FROM service_enquiries WHERE org_id=$1",
          [b],
        )
      ).rows[0].n,
    ).toBe(1);
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
    await Promise.all(actors.map((c) => c.c.dispose()));
    await db.end();
  }
});
