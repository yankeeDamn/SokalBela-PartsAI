import Link from "next/link";
import { Login, Task } from "./Forms";

export function LoginPortals({ active }: { active?: string }) {
  return (
    <nav className="management-nav" aria-label="Sign-in portals">
      {Object.entries({
        customer: "Customer",
        supplier: "Supplier",
        admin: "Super Admin",
      }).map(([key, label]) => (
        <Link
          key={key}
          href={"/login/" + key + "/"}
          aria-current={active === key ? "page" : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

export function PortalEntry({
  title,
  signedIn,
  destination,
  supplier = false,
  admin = false,
}: {
  title: string;
  signedIn: boolean;
  destination?: string;
  supplier?: boolean;
  admin?: boolean;
}) {
  return (
    <main id="main" className="content document">
      <h1>{title}</h1>
      {!signedIn ? (
        <>
          <LoginPortals
            active={admin ? "admin" : supplier ? "supplier" : undefined}
          />
          <Login allowRegistration={!admin} destination={destination} />
        </>
      ) : supplier ? (
        <>
          <p>
            Create a supplier workspace or accept an invitation from your
            business owner.
          </p>
          <Task
            title="Create supplier workspace"
            op="organization"
            path="/api/v1/organizations"
            organizationHome="/supplier/"
            fixed={{ kind: "supplier" }}
            fields={[
              { key: "name", label: "Business name" },
              { key: "region", label: "Service region" },
            ]}
          />
          <Link href="/workspace/">View invitations</Link>
        </>
      ) : (
        <Link href="/workspace/">Select or create a business workspace</Link>
      )}
    </main>
  );
}

export function PortalLinks({
  links,
}: {
  links: { name: string; href: string; detail: string }[];
}) {
  return (
    <div className="dashboard-modules">
      {links.map((link) => (
        <Link key={link.href} href={link.href}>
          <strong>{link.name}</strong>
          <span>{link.detail}</span>
        </Link>
      ))}
    </div>
  );
}
