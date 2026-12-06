"use client";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/experience/Icon";
import "./admin.css";
type Section =
  | "Overview"
  | "Automotive Master Data"
  | "Spare Parts Management"
  | "Catalogue & Data Studio"
  | "Verification Centre"
  | "Supplier Management"
  | "Customer Management"
  | "Procurement"
  | "Analytics"
  | "System Settings";
type Entry = [Section, IconName, string, string?];
const groups: { label: string; links: Entry[] }[] = [
  { label: "Workspace", links: [["Overview", "grid", "/admin/"]] },
  {
    label: "Catalogue",
    links: [
      ["Automotive Master Data", "factory", "/admin/manufacturers/"],
      ["Spare Parts Management", "box", "/admin/parts/"],
      [
        "Catalogue & Data Studio",
        "layers",
        "/catalogue/import/",
        "&from=admin",
      ],
      [
        "Verification Centre",
        "shield",
        "/operations/",
        "&from=admin&section=review#review",
      ],
    ],
  },
  {
    label: "Business",
    links: [
      [
        "Supplier Management",
        "shop",
        "/operations/",
        "&from=admin&section=administration#supplier-evidence",
      ],
      [
        "Customer Management",
        "people",
        "/foundation/",
        "&from=admin&business=customer#organizations",
      ],
      [
        "Procurement",
        "order",
        "/operations/",
        "&from=admin&section=orders#orders",
      ],
    ],
  },
  {
    label: "Platform",
    links: [
      ["Analytics", "chart", "/studio/", "&from=admin#metrics"],
      ["System Settings", "settings", "/workspace/", "#organization"],
    ],
  },
];
export function AdminShell({
  org,
  current,
  children,
}: {
  org: string;
  current: Section;
  children: ReactNode;
}) {
  const [compact, setCompact] = useState(false),
    [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <main id="main" className="admin-shell" data-compact={compact}>
      <aside
        className="admin-side"
        data-open={open}
        onKeyDown={(e) => {
          if (open && e.key === "Escape") {
            setOpen(false);
            trigger.current?.focus();
          }
        }}
      >
        <div className="side-head">
          <span className="icon-tile side-symbol">
            <Icon name="shield" />
          </span>
          <strong className="side-title">Administration</strong>
          <button
            type="button"
            className="side-collapse icon-control"
            aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!compact}
            aria-controls="admin-sections"
            onClick={() => setCompact(!compact)}
          >
            <Icon name="panel" size={16} />
          </button>
          <button
            ref={trigger}
            type="button"
            className="side-menu button secondary"
            aria-expanded={open}
            aria-controls="admin-sections"
            onClick={() => setOpen(!open)}
          >
            <Icon name="panel" size={16} />
            {open ? "Close menu" : "Admin menu"}
          </button>
        </div>
        <nav id="admin-sections" aria-label="Administration sections">
          {groups.map((g) => (
            <div className="side-group" key={g.label}>
              <p>{g.label}</p>
              {g.links.map(([label, icon, path, tail = ""]) => (
                <Link
                  key={label}
                  href={path + "?org=" + org + tail}
                  aria-current={label === current ? "page" : undefined}
                  aria-label={label}
                  title={label}
                  prefetch={false}
                  onClick={() => setOpen(false)}
                >
                  <Icon name={icon} size={18} />
                  <span>{label}</span>
                </Link>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <div className="admin-main management-page portal-page">{children}</div>
    </main>
  );
}
