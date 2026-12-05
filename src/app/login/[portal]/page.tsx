import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/server/auth";
import { Login } from "@/components/pilot/Forms";
import { LoginPortals } from "@/components/pilot/PortalEntry";

const titles = {
  customer: "Customer sign-in",
  supplier: "Supplier sign-in",
  admin: "Super Admin sign-in",
} as const;

export default async function PortalLogin({
  params,
  searchParams,
}: {
  params: Promise<{ portal: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  const { portal } = await params;
  if (portal !== "customer" && portal !== "supplier" && portal !== "admin")
    notFound();
  const target = "/dashboard/?portal=" + portal;
  if (await currentUser()) redirect(target);
  const register =
    portal !== "admin" && (await searchParams).mode === "register";
  return (
    <main id="main" className="content document">
      <h1>{titles[portal]}</h1>
      <LoginPortals active={portal} />
      <Login
        key={portal + register}
        destination={target}
        initialRegister={register}
        allowRegistration={portal !== "admin"}
      />
    </main>
  );
}
