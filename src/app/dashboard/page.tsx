import { redirect } from "next/navigation";
import { currentUser } from "@/server/auth";
import { pool } from "@/server/db";
import { memberships } from "@/server/organizations";

export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ portal?: string }>;
}) {
  const user = await currentUser();
  if (!user) redirect("/workspace/?mode=signin");
  const { portal } = await searchParams;
  const [orgs, grant] = await Promise.all([
    memberships(user.id),
    pool().query(
      "SELECT 1 FROM platform_roles WHERE user_id=$1 AND role='admin'",
      [user.id],
    ),
  ]);
  const customer = orgs.find((o) => o.kind !== "supplier");
  const supplier = orgs.find((o) => o.kind === "supplier");
  if (portal === "supplier" && (supplier || !orgs.length))
    redirect("/supplier/");
  if (portal === "customer" && customer) redirect("/customer/");
  if (grant.rowCount) redirect("/admin/");
  if (customer || !supplier) redirect("/customer/");
  redirect("/supplier/");
}
