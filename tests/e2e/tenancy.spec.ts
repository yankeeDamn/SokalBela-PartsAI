import { test, expect } from "@playwright/test";
import { account, post, success } from "../support/pilot";
test("membership invitations require the recipient and enforce the active organization", async ({
  playwright,
}, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120000);
  const a = await account(playwright, "Fixture owner"),
    b = await account(playwright, "Fixture advisor");
  try {
    const org = await success(a.c, "/api/v1/organizations", {
      name: "Fixture garage",
      kind: "workshop",
      region: "Test",
    });
    expect(
      (
        await b.c.get("/api/v1/workspace", {
          headers: { "x-organization": org.id },
        })
      ).status(),
    ).toBe(403);
    const i = await success(
      a.c,
      "/api/v1/invitations",
      { user: b.id, role: "advisor" },
      org.id,
    );
    expect(
      (await post(a.c, "/api/v1/invitations/accept", { id: i.id })).status(),
    ).toBe(404);
    await success(b.c, "/api/v1/invitations/accept", { id: i.id });
    expect(
      (
        await (
          await b.c.get("/api/v1/workspace", {
            headers: { "x-organization": org.id },
          })
        ).json()
      ).role,
    ).toBe("advisor");
    expect(
      (
        await post(
          b.c,
          "/api/v1/invitations",
          { user: a.id, role: "owner" },
          org.id,
        )
      ).status(),
    ).toBe(403);
    await success(b.c, "/api/auth/sign-out", {});
    expect((await b.c.get("/api/v1/organizations")).status()).toBe(401);
  } finally {
    await a.c.dispose();
    await b.c.dispose();
  }
});
