import { test, expect } from "@playwright/test";
import { account, post, success } from "../support/pilot";
import { randomUUID } from "node:crypto";
import pg from "pg";

test("foundation grants and independent claim review", async ({
  playwright,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120000);
  const url = new URL(process.env.MIGRATION_DATABASE_URL!);
  if (
    !["localhost", "127.0.0.1"].includes(url.hostname) ||
    url.pathname !== "/partsai_test"
  )
    throw Error("Disposable local test database required");
  const db = new pg.Client({ connectionString: url.href });
  const nonce = randomUUID().slice(0, 8);
  const admin = await account(playwright, "Foundation admin");
  const reviewer = await account(playwright, "Foundation reviewer");
  const supplier = await account(playwright, "Foundation supplier");
  const contexts = [admin, reviewer, supplier];
  await db.connect();
  try {
    const organizations = await Promise.all(
      contexts.map((actor, i) =>
        success(actor.c, "/api/v1/organizations", {
          name: "Fixture " + nonce + "-" + i,
          kind: i === 2 ? "supplier" : "workshop",
          region: "Fixture",
        }),
      ),
    );
    const [a, r, s] = organizations.map((o) => o.id);
    await db.query(
      "INSERT INTO platform_roles(user_id,role) VALUES($1,'admin'),($2,'verifier')",
      [admin.id, reviewer.id],
    );
    const act = (c: typeof admin.c, org: string, op: string, fields: unknown) =>
      success(c, "/api/v1/workspace/" + op, fields, org);
    for (const { actor, org, isAdmin } of [
      { actor: admin, org: a, isAdmin: true },
      { actor: supplier, org: s, isAdmin: false },
    ]) {
      const context = await browser.newContext({
        storageState: await actor.c.storageState(),
        viewport: { width: 360, height: 800 },
      });
      try {
        const page = await context.newPage();
        await page.goto("/dashboard/");
        await expect(page).toHaveURL(isAdmin ? /\/admin\/$/ : /\/supplier\/$/);
        await page.goto("http://127.0.0.1:4173/workspace/?org=" + org);
        const nav = page.getByRole("navigation", {
          name: "Workspace navigation",
        });
        const adminLink = nav.getByRole("link", { name: "Super Admin" });
        await expect(adminLink).toHaveCount(isAdmin ? 1 : 0);
        if (isAdmin) {
          await adminLink.click();
          await expect(
            page.getByRole("heading", { name: "Super Admin portal" }),
          ).toBeVisible();
          await expect(
            page.getByRole("heading", { name: "Recent audit events" }),
          ).toBeVisible();
          await page.getByRole("button", { name: "Admin menu" }).click();
          const sections = page.getByRole("navigation", {
            name: "Administration sections",
          });
          await expect(sections.getByRole("link")).toHaveCount(10);
          await page.getByRole("button", { name: "Close menu" }).click();
          await expect(sections).toBeHidden();
          await page
            .getByRole("link", { name: "Add brand", exact: true })
            .click();
          await expect(page.locator("#add-record")).toHaveAttribute("open", "");
          await expect(page.locator("#add-record summary")).toHaveText(
            "Add brand",
          );
          await expect(page).toHaveURL(new RegExp("org=" + org));
        } else {
          await nav.getByRole("link", { name: "Supplier portal" }).click();
          await expect(
            page.getByRole("heading", { name: "Business verification" }),
          ).toBeVisible();
          await page.getByRole("link", { name: /Import a catalogue/ }).click();
          const picker = page.getByLabel("Choose catalogue file");
          await picker.setInputFiles({
            name: "catalogue.pdf",
            mimeType: "application/pdf",
            buffer: Buffer.from("%PDF-"),
          });
          await expect(
            page.getByRole("button", { name: "Read PDF pages" }),
          ).toBeVisible();
          await page
            .getByRole("button", { name: "Choose another file" })
            .click();
          await picker.setInputFiles({
            name: "parts.csv",
            mimeType: "text/csv",
            buffer: Buffer.from(
              "product_name,original_part_number\nFixture,00123",
            ),
          });
          await expect(
            page.getByRole("button", { name: "Queue draft import" }),
          ).toBeDisabled();
          await page.getByText("Choose a format manually").click();
          await page
            .getByRole("link", { name: "CSV or Excel", exact: true })
            .click();
          await expect(page.getByLabel("CSV or Excel catalogue")).toBeVisible();
          await page.goto("/admin/?org=" + org);
          await expect(
            page.getByRole("heading", { name: "Recent audit events" }),
          ).toHaveCount(0);
          await expect(
            page.getByRole("heading", { name: "404" }),
          ).toBeVisible();
          await page.goto("/supplier/?org=" + a);
          await expect(
            page.getByRole("heading", { name: "404" }),
          ).toBeVisible();
        }
        const dimensions = await page.evaluate(() => ({
          width: document.documentElement.clientWidth,
          scroll: document.documentElement.scrollWidth,
        }));
        expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width + 2);
      } finally {
        await context.close();
      }
    }
    const make = await act(admin.c, a, "manufacturer", {
      name: "Synthetic " + nonce,
    });
    const model = await act(admin.c, a, "vehicle", {
      name: "Synthetic model",
      manufacturer: make.id,
    });
    const category = await act(admin.c, a, "category", {
      name: "Synthetic " + nonce,
    });
    expect(
      (
        await post(
          supplier.c,
          "/api/v1/workspace/brand",
          { name: "Denied", manufacturer: make.id },
          s,
        )
      ).status(),
    ).toBe(403);
    await act(admin.c, a, "brand", {
      name: "Synthetic " + nonce,
      manufacturer: make.id,
    });
    await act(admin.c, a, "variant", {
      model: model.id,
      name: "Synthetic variant",
      source: "Disposable fixture",
    });
    await act(admin.c, a, "attribute", {
      category: category.id,
      name: "Diameter",
      unit: "mm",
    });
    const part = await act(supplier.c, s, "draft", {
      manufacturer: make.id,
      category: category.id,
      name: "Synthetic bearing",
      number: "FIX-" + nonce,
      source: "Disposable fixture",
      permission: "Test only",
    });
    const claim = await act(supplier.c, s, "add-claim", {
      part: part.id,
      kind: "compatibility",
      label: "Model",
      value: "Synthetic model",
      vehicle: model.id,
      source: "Disposable fixture",
      public_source: "Test only",
    });
    await act(supplier.c, s, "review", {
      id: part.id,
      step: "submitted",
    });
    await act(admin.c, a, "review", {
      id: part.id,
      step: "under_review",
      reviewer: reviewer.id,
    });
    expect(
      (
        await post(
          admin.c,
          "/api/v1/workspace/approve-claim",
          { id: claim.id },
          a,
        )
      ).status(),
    ).toBe(403);
    await act(reviewer.c, r, "approve-claim", { id: claim.id });
    const unpublished = await supplier.c.get("/api/v1/parts/" + part.id);
    expect(unpublished.status()).toBe(404);
    expect(
      (
        await post(
          supplier.c,
          "/api/v1/workspace/account-status",
          { id: admin.id, status: "suspend", reason: "Denied" },
          s,
        )
      ).status(),
    ).toBe(403);
    await act(admin.c, a, "account-status", {
      id: supplier.id,
      status: "suspend",
      reason: "Disposable test",
    });
    const denied = await supplier.c.get("/api/v1/organizations");
    expect(denied.status()).toBe(401);
    await act(admin.c, a, "account-status", {
      id: supplier.id,
      status: "restore",
      reason: "Disposable test",
    });
  } finally {
    await db.end();
    await Promise.all(contexts.map((actor) => actor.c.dispose()));
  }
});
