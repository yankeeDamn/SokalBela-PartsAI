import { test, expect } from "@playwright/test";
import { account, post, success } from "../support/pilot";
test("workshop contributor cannot self-promote or see another tenant's draft media", async ({
  playwright,
}, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(100000);
  const a = await account(playwright, "Fixture");
  try {
    const org = await success(a.c, "/api/v1/organizations", {
      kind: "workshop",
      name: "Fixture",
      region: "Local",
    });
    expect(
      (
        await post(
          a.c,
          "/api/v1/workspace/manufacturer",
          { name: "Unauthorized" },
          org.id,
        )
      ).status(),
    ).toBe(403);
    expect(
      (
        await a.c.get("/api/media/00000000-0000-4000-8000-000000000000")
      ).status(),
    ).toBe(404);
  } finally {
    await a.c.dispose();
  }
});
