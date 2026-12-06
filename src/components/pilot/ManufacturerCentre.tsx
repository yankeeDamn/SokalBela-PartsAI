"use client";

import Link from "next/link";
import { useState } from "react";
import { Task, type Field } from "./Forms";
import type {
  Manufacturer,
  Brand,
  VehicleModel,
  VehicleVariant,
} from "@/server/manufacturer-management";

type Entity = "manufacturer" | "brand" | "vehicle";
type RecordRow = Manufacturer | Brand | VehicleModel;

const titles: Record<Entity, string> = {
  manufacturer: "Manufacturers",
  brand: "Brands",
  vehicle: "Vehicle models",
};

export function ManufacturerCentre({
  org,
  create,
  manufacturers,
  brands,
  models,
  variants,
}: {
  org: string;
  create?: "brand" | "manufacturer";
  manufacturers: Manufacturer[];
  brands: Brand[];
  models: VehicleModel[];
  variants: VehicleVariant[];
}) {
  const [entity, setEntity] = useState<Entity>(create ?? "manufacturer");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("active");
  const [parent, setParent] = useState("");
  const [page, setPage] = useState(0);
  const choices = manufacturers
    .filter((m) => !m.archived)
    .map((m) => ({ id: m.id, name: m.name }));
  const parentName = (id: string | null) =>
    manufacturers.find((m) => m.id === id)?.name ?? "Unassigned";
  const fields = (record?: RecordRow): Field[] => [
    {
      key: "name",
      label: "Name",
      initial: record?.name,
    },
    ...(entity === "manufacturer"
      ? []
      : [
          {
            key: "manufacturer",
            label: "Manufacturer",
            options: choices,
            initial:
              record && "manufacturer_id" in record
                ? (record.manufacturer_id ?? "")
                : parent,
          },
        ]),
  ];
  const records: RecordRow[] =
    entity === "manufacturer"
      ? manufacturers
      : entity === "brand"
        ? brands
        : models;
  const visible = records.filter((record) => {
    const linkedName =
      "manufacturer_id" in record ? parentName(record.manufacturer_id) : "";
    return (
      (status === "all" || record.archived === (status === "archived")) &&
      (!parent ||
        entity === "manufacturer" ||
        ("manufacturer_id" in record && record.manufacturer_id === parent)) &&
      (record.name + " " + linkedName)
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    );
  });
  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(visible.length / 30) - 1),
  );

  return (
    <>
      <section className="dashboard-metrics" aria-label="Master data summary">
        {[
          [
            manufacturers.filter((m) => !m.archived).length,
            "Active manufacturers",
          ],
          [brands.filter((b) => !b.archived).length, "Active brands"],
          [models.filter((m) => !m.archived).length, "Active vehicle models"],
          [variants.length, "Vehicle variants"],
        ].map(([value, label]) => (
          <article key={label}>
            <p>{label}</p>
            <strong>{value}</strong>
          </article>
        ))}
      </section>
      <nav className="management-nav" aria-label="Master record type">
        {(Object.keys(titles) as Entity[]).map((key) => (
          <button
            type="button"
            key={key}
            className={`button ${key === entity ? "primary" : "secondary"}`}
            aria-pressed={key === entity}
            onClick={() => {
              setEntity(key);
              setPage(0);
              setQuery("");
              setStatus("active");
              setParent("");
            }}
          >
            {titles[key]}
          </button>
        ))}
      </nav>
      <details
        className="workspace-panel"
        key={entity}
        id="add-record"
        open={create === entity || undefined}
      >
        <summary>Add {entity === "vehicle" ? "vehicle model" : entity}</summary>
        {entity !== "manufacturer" && !choices.length ? (
          <p>
            Create an active manufacturer first.{" "}
            <Link
              className="text-link"
              href={
                "/admin/manufacturers/?org=" +
                org +
                "&add=manufacturer#add-record"
              }
            >
              Add manufacturer
            </Link>
          </p>
        ) : (
          <Task
            title="Create record"
            op="manage-manufacturer"
            org={org}
            fixed={{ entity, operation: "create" }}
            fields={fields()}
          />
        )}
      </details>
      <section className="workspace-panel">
        <h2>Find {titles[entity].toLowerCase()}</h2>
        <div className="task">
          <label>
            Search master records
            <input
              type="search"
              placeholder="Name or manufacturer"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
            />
          </label>
          <label>
            Record status
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(0);
              }}
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
              <option value="all">All</option>
            </select>
          </label>
          {entity !== "manufacturer" && (
            <label>
              Filter by manufacturer
              <select
                value={parent}
                onChange={(e) => {
                  setParent(e.target.value);
                  setPage(0);
                }}
              >
                <option value="">All manufacturers</option>
                {manufacturers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <p aria-live="polite">{visible.length} matching records</p>
      </section>
      <section className="workspace-panel">
        <h2>{titles[entity]}</h2>
        {!visible.length && <p>No records match these filters.</p>}
        {visible
          .slice(currentPage * 30, currentPage * 30 + 30)
          .map((record) => {
            const linked =
              "parts" in record
                ? record.parts + record.brands + record.models
                : "variants" in record
                  ? record.variants + record.claims
                  : 0;
            return (
              <details className="workspace-panel" key={record.id}>
                <summary>
                  {record.name} ·{" "}
                  <span className="status-pill" data-muted={record.archived}>
                    {record.archived ? "Archived" : "Active"}
                  </span>
                </summary>
                {"manufacturer_id" in record && (
                  <p>Manufacturer: {parentName(record.manufacturer_id)}</p>
                )}
                {"parts" in record && (
                  <>
                    <p>
                      {record.parts} linked parts · {record.published} published
                      · {record.brands} brands · {record.models} vehicle models
                    </p>
                    <p>
                      Brands:{" "}
                      {brands
                        .filter((b) => b.manufacturer_id === record.id)
                        .map((b) => b.name)
                        .join(", ") || "None"}
                    </p>
                    <p>
                      Models:{" "}
                      {models
                        .filter((m) => m.manufacturer_id === record.id)
                        .map((m) => m.name)
                        .join(", ") || "None"}
                    </p>
                  </>
                )}
                {"variants" in record && (
                  <>
                    <p>
                      {record.variants} variants · {record.claims} technical
                      claims
                    </p>
                    {variants
                      .filter((v) => v.model_id === record.id)
                      .map((v) => (
                        <p key={v.id}>
                          {v.name} · {v.market}
                        </p>
                      ))}
                    {!record.archived && (
                      <details>
                        <summary>Add Indian vehicle variant</summary>
                        <Task
                          title="Save variant"
                          op="variant"
                          org={org}
                          fixed={{ model: record.id }}
                          fields={[
                            { key: "name", label: "Variant name" },
                            { key: "source", label: "Authorized source" },
                          ]}
                        />
                      </details>
                    )}
                  </>
                )}
                {record.archived ? (
                  <Task
                    title="Restore record"
                    op="manage-manufacturer"
                    org={org}
                    fixed={{ entity, operation: "restore", id: record.id }}
                  />
                ) : linked ? (
                  <p>
                    Linked records protect this identity. Reviewed corrections
                    must use the technical review workflow.
                  </p>
                ) : (
                  <>
                    <Task
                      key={JSON.stringify(record)}
                      title="Save changes"
                      op="manage-manufacturer"
                      org={org}
                      fixed={{ entity, operation: "edit", id: record.id }}
                      fields={fields(record)}
                    />
                    <Task
                      title="Archive record"
                      op="manage-manufacturer"
                      org={org}
                      confirmation={
                        record.name +
                        " will be hidden from active selections. Historical references are retained."
                      }
                      fixed={{ entity, operation: "archive", id: record.id }}
                    />
                  </>
                )}
              </details>
            );
          })}
        {visible.length > 30 && (
          <div className="actions">
            <button
              className="button secondary"
              disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}
            >
              Previous
            </button>
            <span>
              Page {currentPage + 1} of {Math.ceil(visible.length / 30)}
            </span>
            <button
              className="button secondary"
              disabled={(currentPage + 1) * 30 >= visible.length}
              onClick={() => setPage(currentPage + 1)}
            >
              Next
            </button>
          </div>
        )}
      </section>
    </>
  );
}
