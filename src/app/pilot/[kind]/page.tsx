import { notFound } from "next/navigation";
import { Enquiry } from "@/components/Enquiry";
import { parseEnv } from "@/lib/env";

export const dynamicParams = false;
export function generateStaticParams() {
  return [{ kind: "supplier" }, { kind: "demo" }];
}
export default async function PilotPage({
  params,
}: {
  params: Promise<{ kind: string }>;
}) {
  const { kind } = await params;
  if (kind !== "supplier" && kind !== "demo") notFound();
  return (
    <main id="main" className="content document">
      <p className="kicker">Business pilot</p>
      <h1>
        {kind === "supplier"
          ? "Supplier pilot enquiry"
          : "Request a business demo"}
      </h1>
      <Enquiry
        kind={kind}
        email={parseEnv(process.env).NEXT_PUBLIC_PILOT_EMAIL}
      />
    </main>
  );
}
