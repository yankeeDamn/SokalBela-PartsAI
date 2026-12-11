import { test, expect, type APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import pg from "pg";
import sharp from "sharp";
import { account, origin, post, success } from "../support/pilot";

test("publication, reviewed references and dataset rights follow withdrawal", async ({
  playwright,
  request,
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "One database workflow per run");
  test.setTimeout(120000);
  const url = new URL(process.env.MIGRATION_DATABASE_URL!);
  if (url.hostname !== "127.0.0.1" || url.pathname !== "/partsai_test")
    throw new Error("Disposable test database required");
  const db = new pg.Client({ connectionString: url.href });
  const nonce = randomUUID().slice(0, 8);
  const admin = await account(playwright, "Evidence admin");
  const reviewer = await account(playwright, "Independent evidence reviewer");
  const contributor = await account(playwright, "Evidence supplier");
  const people = [admin, reviewer, contributor];
  try {
    await db.connect();
    const orgs = await Promise.all(
      people.map((person, i) =>
        success(person.c, "/api/v1/organizations", {
          name: "Fixture " + nonce + " " + i,
          kind: i === 2 ? "supplier" : "workshop",
          region: "Synthetic",
        }),
      ),
    );
    const [a, r, s] = orgs.map((o) => o.id);
    await db.query(
      "INSERT INTO platform_roles(user_id,role) VALUES ($1,'admin'),($2,'verifier')",
      [admin.id, reviewer.id],
    );
    const invite = await success(
      admin.c,
      "/api/v1/invitations",
      { role: "annotator", user: contributor.id },
      a,
    );
    await success(contributor.c, "/api/v1/invitations/accept", {
      id: invite.id,
    });
    const act = (c: APIRequestContext, org: string, op: string, f: unknown) =>
      success(c, "/api/v1/workspace/" + op, f, org);
    const make = await act(admin.c, a, "manufacturer", {
      name: "Synthetic evidence " + nonce,
    });
    const model = await act(admin.c, a, "vehicle", {
      manufacturer: make.id,
      name: "Synthetic test model",
    });
    const categories = await (await request.get("/api/v1/categories")).json();
    const createPart = (suffix: string) =>
      act(contributor.c, s, "draft", {
        manufacturer: make.id,
        category: categories[0].id,
        name: "Synthetic image fixture",
        number: "FIX-" + suffix + nonce,
        source: "Private test document",
        permission: "Disposable fixture",
      });
    const part = await createPart("A");
    const alt = await createPart("B");
    const reference = "TESTALT" + nonce;
    const addClaim = (f: Record<string, string>) =>
      act(contributor.c, s, "add-claim", {
        part: part.id,
        source: "Private test document",
        public_source: "Approved public excerpt",
        ...f,
      });
    const fit = await addClaim({
      kind: "compatibility",
      label: "Model",
      value: "Synthetic test model",
      vehicle: model.id,
    });
    const oem = await addClaim({
      kind: "oem",
      label: "Fixture cross-reference",
      value: "OEM-" + nonce,
    });
    const cross = await addClaim({
      kind: "alternative",
      label: "Alternative",
      value: reference,
      alternative: alt.id,
    });
    await addClaim({
      kind: "specification",
      label: "Pending technical note",
      value: "Not independently reviewed",
    });
    const pixels = await sharp({
      create: { width: 64, height: 48, channels: 3, background: "#747474" },
    })
      .png()
      .toBuffer();
    async function upload(rights: boolean) {
      const response = await contributor.c.post("/api/media", {
        headers: {
          origin,
          "content-type": "image/png",
          "x-organization": s,
          "x-part": part.id,
          "x-view": "illustration",
          "x-source": "Test author",
          "x-rights": "Synthetic fixture author grants public display rights",
          "x-dataset-rights": rights ? "yes" : "no",
        },
        data: pixels,
      });
      expect(response.ok()).toBeTruthy();
      return (await response.json()).id;
    }
    const licensed = await upload(true),
      displayOnly = await upload(false);
    const media = "/api/media/" + licensed;
    const root = "/api/v1/parts/" + part.id;
    const search = "/api/v1/parts/search?q=" + reference;
    const get = async (path: string) => {
      const result = await request.get(path);
      expect(result.status()).toBe(200);
      return result.json();
    };
    expect((await request.get(media)).status()).toBe(404);
    expect((await request.get(root + "/compatibility")).status()).toBe(404);
    const assign = async (id: string) => {
      await act(contributor.c, s, "review", { id, step: "submitted" });
      await act(admin.c, a, "review", {
        id,
        step: "under_review",
        reviewer: reviewer.id,
      });
    };
    const publish = async (id: string) => {
      await act(reviewer.c, r, "review", {
        id,
        step: "verified",
        evidence: "Checked synthetic identity",
      });
      await act(admin.c, a, "review", { id, step: "published" });
    };
    await assign(part.id);
    for (const v of [fit, cross, oem])
      await act(reviewer.c, r, "approve-claim", { id: v.id });
    for (const id of [licensed, displayOnly])
      await act(reviewer.c, r, "approve-media", { id });
    expect((await request.get(media)).status()).toBe(404);
    await publish(part.id);
    // Keep the selected part through guest sign-in and purchase-workspace onboarding.
    const shopper = await account(playwright, "RFQ onboarding");
    people.push(shopper);
    await page.goto(
      "/operations/?part=" + part.id + "&section=rfq&region=Rampurhat#rfq",
    );
    await page.getByLabel("Email", { exact: true }).fill(shopper.email);
    await page.getByLabel("Password", { exact: true }).fill(shopper.password);
    await page
      .locator("main")
      .getByRole("button", { name: "Sign in", exact: true })
      .click();
    await page
      .getByLabel("Business name", { exact: true })
      .fill("Test buyer " + nonce);
    await page.getByLabel("Business type").selectOption("workshop");
    await page
      .getByRole("button", { name: "Create purchasing workspace" })
      .click();
    const rfq = page.locator("#rfq");
    await expect(rfq).toHaveAttribute("open", "");
    await expect(rfq.getByLabel("Selected part")).toHaveValue(part.id);
    await expect(rfq.getByLabel("Delivery region")).toHaveValue("Rampurhat");
    await page
      .getByRole("navigation", { name: "Account navigation" })
      .getByRole("button", { name: "Sign out" })
      .click();
    await expect(
      page
        .locator("main")
        .getByRole("button", { name: "Sign in", exact: true }),
    ).toBeVisible();
    const detail = await get(root);
    expect(detail.fitment).toBe("Verified for listed vehicle models");
    expect(detail.claims).toHaveLength(2);
    const compatibility = await get(root + "/compatibility");
    expect(compatibility).toEqual([
      expect.objectContaining({
        vehicle_model: model.id,
        public_source: "Approved public excerpt",
      }),
    ]);
    expect(compatibility[0]).not.toHaveProperty("source");
    expect(await get(root + "/alternatives")).toEqual([]);
    expect(await get(search)).toEqual([]);
    const image = await request.get(media + "?thumb=1");
    expect(image.headers()["content-type"]).toBe("image/webp");
    expect(image.headers()["cache-control"]).toContain("no-store");
    await assign(alt.id);
    await publish(alt.id);
    await page.goto("/compare/?a=" + part.id);
    const second = page.getByRole("group", { name: "Second part" });
    const other = await get("/api/v1/parts/" + alt.id);
    await second.getByRole("searchbox").fill(other.original_number);
    await second.getByRole("button", { name: "Find matches" }).click();
    await second.getByLabel("Selected part").selectOption(alt.id);
    await page.getByRole("button", { name: "Compare", exact: true }).click();
    await expect(page.getByRole("table")).toContainText(other.original_number);

    expect((await get("/api/v1/parts/" + alt.id)).fitment).toBe("Unverified");
    expect((await get(root + "/alternatives"))[0].alternative).toBe(alt.id);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/discover/" + part.id + "/");
    await expect(
      page.getByRole("heading", { name: "Technical specifications" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Copy product link" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "View reviewed alternative" }),
    ).toHaveAttribute("href", "/discover/" + alt.id + "/");
    await expect(page.locator("#part-oem")).toContainText("OEM-" + nonce);
    await expect(page.locator("main")).not.toContainText(
      "Private test document",
    );
    await expect(page.locator("main")).not.toContainText(
      "Pending technical note",
    );
    await page.goto(
      "/compare/?" + new URLSearchParams({ a: part.id, b: alt.id }),
    );
    const table = page.getByRole("table", {
      name: "Published catalogue information and reviewed evidence",
    });
    await expect(
      table.getByRole("row", { name: /Vehicle fitment/ }),
    ).toContainText("Synthetic test model");
    await expect(
      table.getByRole("row", { name: /Approved alternatives/ }),
    ).toContainText(reference);
    await expect(
      table.getByRole("row", { name: /Reviewed OEM cross-references/ }),
    ).toContainText("OEM-" + nonce);
    await expect(table).not.toContainText("Private test document");
    const width = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(width).toBeLessThanOrEqual(2);
    expect((await get(search))[0].id).toBe(part.id);
    await act(admin.c, a, "review", { id: alt.id, step: "suspended" });
    expect(await get(root + "/alternatives")).toEqual([]);
    expect(await get(search)).toEqual([]);
    const assignMedia = (id: string) => ({
      op: "assign",
      media: id,
      assignee: contributor.id,
      type: "classification",
    });
    expect(
      (
        await post(admin.c, "/api/studio", assignMedia(displayOnly), a)
      ).status(),
    ).toBe(409);
    const task = await success(
      admin.c,
      "/api/studio",
      assignMedia(licensed),
      a,
    );
    await success(
      contributor.c,
      "/api/studio",
      { op: "annotate", id: task.id, label: "Synthetic test class" },
      a,
    );
    const verdict = {
      op: "decide",
      id: task.id,
      decision: "approved",
      feedback: "Checked rights and label",
    };
    expect(
      (await post(contributor.c, "/api/studio", verdict, a)).status(),
    ).toBe(403);
    await success(admin.c, "/api/studio", verdict, a);
    const dataset = await success(
      admin.c,
      "/api/studio",
      {
        op: "dataset",
        name: "Test " + nonce,
        version: 1,
        tasks: task.id,
        guidelines: "Synthetic data only",
      },
      a,
    );
    const exportPath =
      "/api/studio/export?" + new URLSearchParams({ org: a, id: dataset.id });
    expect((await contributor.c.get(exportPath)).status()).toBe(403);
    const exported = await admin.c.get(exportPath);
    expect(exported.status()).toBe(200);
    expect((await exported.json()).items).toEqual([
      expect.objectContaining({
        image_id: licensed,
        label: "Synthetic test class",
      }),
    ]);
    await act(admin.c, a, "review", { id: part.id, step: "suspended" });
    expect((await request.get(media)).status()).toBe(404);
    expect((await request.get(root)).status()).toBe(404);
    expect((await admin.c.get(exportPath)).status()).toBe(409);
  } finally {
    await db.end();
    await Promise.all(people.map((p) => p.c.dispose()));
  }
});
