"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Icon, type IconName } from "./Icon";
type Category = { id: string; name: string };
const preferred = [
  "Wheel bearings",
  "Brake drums",
  "Axle assemblies",
  "Tipping cylinders",
  "Suspension bushes",
  "Wheel hubs",
];
function rank(name: string) {
  const index = preferred.indexOf(name);
  return index < 0 ? preferred.length : index;
}
function categoryIcon(name: string): IconName {
  if (/bearing|hub|seal/i.test(name)) return "bearing";
  if (/brake|drum/i.test(name)) return "drum";
  if (/axle|trailer/i.test(name)) return "axle";
  if (/hydraulic|cylinder/i.test(name)) return "cylinder";
  if (/bush|spring|suspension/i.test(name)) return "spring";
  return "box";
}
export function CategoryCards() {
  const [items, setItems] = useState<Category[] | null>(null),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/v1/categories", {
          signal: controller.signal,
        });
        if (!response.ok) throw Error();
        const rows: Category[] = await response.json();
        setItems(
          rows
            .sort(
              (a, b) =>
                rank(a.name) - rank(b.name) || a.name.localeCompare(b.name),
            )
            .slice(0, 6),
        );
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, []);
  return (
    <section
      className="content category-shelf"
      aria-labelledby="category-heading"
    >
      <div className="section-top">
        <h2 id="category-heading">Browse by category</h2>
        <Link className="text-link" href="/discover/">
          All categories <Icon name="arrow" size={16} />
        </Link>
      </div>
      {failed || items?.length === 0 ? (
        <p className="inline-empty">
          {failed
            ? "Categories couldn’t be loaded. Open the catalogue to search by number."
            : "Categories will appear here as they are added."}
        </p>
      ) : (
        <div className="category-cards" aria-busy={!items}>
          {items
            ? items.map((c) => (
                <Link
                  className="category-card"
                  href={
                    "/discover/?category=" +
                    encodeURIComponent(c.id) +
                    "#results"
                  }
                  key={c.id}
                >
                  <span className="icon-tile">
                    <Icon name={categoryIcon(c.name)} />
                  </span>
                  <strong>{c.name}</strong>
                  <Icon name="right" size={14} />
                </Link>
              ))
            : Array.from({ length: 6 }, (_, i) => (
                <div
                  key={i}
                  className="category-card skeleton"
                  aria-hidden="true"
                />
              ))}
        </div>
      )}
    </section>
  );
}
