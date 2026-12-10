import { test, expect } from "@playwright/test";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { account, post, success } from "../support/pilot";

test("bulk review preserves independent evidence, rights and atomic publication", async ({
  playwright,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(90000);
  const url = new URL(process.env.MIGRATION_DATABASE_URL!);
  if (url.hostname !== "127.0.0.1" || url.pathname !== "/partsai_test")
    throw Error("Disposable database required");
  const db = new pg.Client({ connectionString: url.href });
  const author = await account(playwright, "Bulk author");
  const reviewer = await account(playwright, "Bulk reviewer");
  const path = "/api/v1/workspace/bulk-review";
  await db.connect();
  try {
    const org = (
      await success(author.c, "/api/v1/organizations", {
        kind: "workshop",
        name: "Bulk author " + randomUUID(),
        region: "Fixture",
      })
    ).id;
    const otherOrg = (
      await success(reviewer.c, "/api/v1/organizations", {
        kind: "workshop",
        name: "Bulk reviewer " + randomUUID(),
        region: "Fixture",
      })
    ).id;
    await db.query(
      "INSERT INTO platform_roles(user_id,role) VALUES($1,'admin'),($2,'admin')",
      [author.id, reviewer.id],
    );
    const manufacturer = (
      await success(
        author.c,
        "/api/v1/workspace/manufacturer",
        { name: "Review fixture " + randomUUID() },
        org,
      )
    ).id;
    const category = (
      await db.query(
        "SELECT id FROM categories WHERE archived_at IS NULL LIMIT 1",
      )
    ).rows[0].id;
    const assembly = randomUUID();
    const create = async (name: string, permission: string) =>
      success(
        author.c,
        "/api/v1/workspace/manage-part",
        {
          operation: "create",
          manufacturer,
          category,
          number: "BATCH-" + randomUUID(),
          name,
          source: "Disposable fixture · Assembly " + assembly + " · Item 1",
          permission,
          specifications: {},
        },
        org,
      );
    const publicPart = await create(
      "Display fixture",
      "Synthetic author grants confirmed public display licence",
    );
    const privatePart = await create("Private fixture", "Internal testing");
    const entries = [publicPart, privatePart].map((p) => ({ id: p.id }));
    const batch = (step: string, extra: Record<string, unknown> = {}) => ({
      step,
      confirmed: true,
      entries,
      ...extra,
    });
    expect(
      (await post(reviewer.c, path, batch("submitted"), otherOrg)).status(),
    ).toBe(403);
    expect(
      (
        await post(
          author.c,
          path,
          batch("submitted", { confirmed: false }),
          org,
        )
      ).status(),
    ).toBe(400);
    const context = await browser.newContext({
      storageState: await author.c.storageState(),
      viewport: { width: 390, height: 844 },
    });
    try {
      const page = await context.newPage();
      await page.goto(
        "/operations/?org=" +
          org +
          "&section=review&assembly=" +
          assembly +
          "#review",
      );
      const panel = page.getByRole("region", { name: "Bulk technical review" });
      await expect(
        panel.getByText("2 eligible records for this action."),
      ).toBeVisible();
      await panel
        .getByRole("button", { name: "Select all eligible records" })
        .click();
      await panel.getByLabel(/I confirm this action/).check();
      await panel
        .getByRole("button", { name: "Submit drafts", exact: true })
        .click();
      await expect(
        panel.getByText("2 master records updated to submitted."),
      ).toBeVisible();
    } finally {
      await context.close();
    }
    expect(
      (
        await post(
          author.c,
          path,
          batch("under_review", { reviewer: author.id }),
          org,
        )
      ).status(),
    ).toBe(409);
    await success(
      author.c,
      path,
      batch("under_review", { reviewer: reviewer.id }),
      org,
    );
    expect(
      (await post(reviewer.c, path, batch("verified"), otherOrg)).status(),
    ).toBe(400);
    const verified = batch("verified", {
      entries: entries.map((e) => ({
        ...e,
        evidence: "Individually checked disposable source identity",
      })),
    });
    expect((await post(author.c, path, verified, org)).status()).toBe(403);
    await success(reviewer.c, path, verified, otherOrg);
    expect((await post(author.c, path, batch("published"), org)).status()).toBe(
      409,
    );
    const states = await db.query(
      "SELECT state FROM parts WHERE id=ANY($1::uuid[]) ORDER BY id",
      [entries.map((e) => e.id)],
    );
    expect(states.rows).toEqual([{ state: "verified" }, { state: "verified" }]);
    await success(
      author.c,
      path,
      batch("published", { entries: [{ id: publicPart.id }] }),
      org,
    );
    expect(
      (await reviewer.c.get("/api/v1/parts/" + publicPart.id)).status(),
    ).toBe(200);
    expect(
      (await reviewer.c.get("/api/v1/parts/" + privatePart.id)).status(),
    ).toBe(404);
  } finally {
    await db.end();
    await author.c.dispose();
    await reviewer.c.dispose();
  }
});
