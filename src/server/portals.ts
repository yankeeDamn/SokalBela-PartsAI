import { notFound } from "next/navigation";
import { currentUser } from "./auth";
import { asMember, pool, type Context } from "./db";
import { memberships } from "./organizations";

type Portal = "customer" | "admin" | "supplier" | "import";

export function canImport(ctx: Pick<Context, "grants" | "kind" | "role">) {
  return (
    ctx.grants.some((r) => r === "admin" || r === "catalogue") ||
    (ctx.kind === "supplier" && ["owner", "inventory"].includes(ctx.role))
  );
}

export async function portalSession(portal: Portal, requested?: string) {
  const user = await currentUser();
  if (!user) return null;
  const organizations = await memberships(user.id);
  const eligible =
    portal === "supplier"
      ? organizations.filter((o) => o.kind === "supplier")
      : portal === "customer"
        ? organizations.filter((o) => o.kind !== "supplier")
        : organizations;
  // Direct import links can be opened by members of several businesses.
  const supplierContributor =
    portal === "import" && !requested
      ? eligible.find((o) =>
          canImport({ kind: o.kind, role: o.role, grants: [] }),
        )
      : undefined;
  if (portal === "admin" && !organizations.length) {
    const grant = await pool().query(
      "SELECT 1 FROM platform_roles WHERE user_id=$1 AND role='admin'",
      [user.id],
    );
    if (!grant.rowCount) notFound();
  }
  const org =
    requested !== undefined
      ? eligible.find((o) => o.id === requested)
      : (supplierContributor ?? eligible[0]);
  if (requested !== undefined && !org) notFound();
  return { user, org, organizations: eligible };
}

export async function portalData<T>(
  portal: Portal,
  user: string,
  org: string,
  read: (ctx: Context) => Promise<T>,
) {
  return asMember(user, org, (ctx) => {
    if (
      (portal === "admin" && !ctx.grants.includes("admin")) ||
      (portal === "supplier" && ctx.kind !== "supplier") ||
      (portal === "customer" && ctx.kind === "supplier") ||
      (portal === "import" && !canImport(ctx))
    )
      notFound();
    return read(ctx);
  });
}
