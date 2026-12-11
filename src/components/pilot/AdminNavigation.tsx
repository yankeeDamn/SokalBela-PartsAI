import Link from "next/link";

const modules = [
  ["overview", "Overview", "/admin/"],
  ["parts", "Spare parts", "/admin/parts/"],
  ["epc", "EPC Studio", "/admin/epc/"],
  ["categories", "Categories", "/admin/categories/"],
  ["manufacturers", "Manufacturers", "/admin/manufacturers/"],
  ["images", "Image library", "/admin/images/"],
  ["enquiries", "Enquiries", "/admin/enquiries/"],
] as const;

export function AdminNavigation({
  org,
  active,
}: {
  org: string;
  active: (typeof modules)[number][0];
}) {
  const scope = "?org=" + encodeURIComponent(org);
  return (
    <nav className="admin-module-nav" aria-label="Super Admin tools">
      {modules.map(([key, label, path]) => (
        <Link
          key={key}
          href={path + scope}
          aria-current={active === key ? "page" : undefined}
        >
          {label}
        </Link>
      ))}
      <Link href={"/catalogue/import/" + scope}>Import catalogue</Link>
      <Link href={"/studio/" + scope}>Data Studio</Link>
      <Link href={"/operations/" + scope + "&section=review#review"}>
        Review queue
      </Link>
    </nav>
  );
}
