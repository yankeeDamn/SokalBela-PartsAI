"use client";

import { useState } from "react";
import { Task, type Field } from "./Forms";

type Category = {
  id: string;
  name: string;
  group_name: string;
  description: string;
  archived: boolean;
  parts: number;
  published: number;
  attributes: number;
};

function fields(category?: Category): Field[] {
  return [
    { key: "name", label: "Category name", initial: category?.name },
    {
      key: "group",
      label: "Parent group",
      initial: category?.group_name ?? "Other",
    },
    {
      key: "description",
      label: "Description (optional)",
      initial: category?.description,
      optional: true,
    },
  ];
}

export function CategoryCentre({
  org,
  categories,
}: {
  org: string;
  categories: Category[];
}) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [status, setStatus] = useState("active");
  const groups = [...new Set(categories.map((c) => c.group_name))].sort();
  const visible = categories.filter(
    (c) =>
      (!group || c.group_name === group) &&
      (status === "all" || c.archived === (status === "archived")) &&
      (c.name + " " + c.group_name + " " + c.description)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <section className="dashboard-metrics" aria-label="Category summary">
        <article>
          <p>Active categories</p>
          <strong>{categories.filter((c) => !c.archived).length}</strong>
        </article>
        <article>
          <p>Parent groups</p>
          <strong>{groups.length}</strong>
        </article>
        <article>
          <p>Archived categories</p>
          <strong>{categories.filter((c) => c.archived).length}</strong>
        </article>
      </section>
      <details className="workspace-panel">
        <summary>Add a category</summary>
        <p>
          Enter an existing parent group or a new one. Groups organize the
          catalogue without changing part identifiers.
        </p>
        {groups.length > 0 && <p>Existing groups: {groups.join(", ")}</p>}
        <Task
          title="Create category"
          op="manage-category"
          org={org}
          fixed={{ operation: "create" }}
          fields={fields()}
        />
      </details>
      <section className="workspace-panel" aria-label="Filter categories">
        <h2>Find categories</h2>
        <div className="task">
          <label>
            Search categories
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Name, group or description"
            />
          </label>
          <label>
            Filter by group
            <select value={group} onChange={(e) => setGroup(e.target.value)}>
              <option value="">All groups</option>
              {groups.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            Category status
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="active">Active</option>
              <option value="archived">Archived</option>
              <option value="all">All</option>
            </select>
          </label>
        </div>
        <p aria-live="polite">{visible.length} matching categories</p>
        <button
          className="button secondary"
          type="button"
          onClick={() => {
            setQuery("");
            setGroup("");
            setStatus("active");
          }}
        >
          Reset category filters
        </button>
      </section>
      {!visible.length && (
        <section className="workspace-panel">
          <p>No categories match these filters.</p>
        </section>
      )}
      {groups
        .filter((name) => visible.some((c) => c.group_name === name))
        .map((name) => (
          <section className="workspace-panel" key={name}>
            <h2>{name}</h2>
            {visible
              .filter((c) => c.group_name === name)
              .map((c) => (
                <details className="workspace-panel" key={c.id}>
                  <summary>
                    {c.name} · {c.archived ? "Archived" : "Active"}
                  </summary>
                  <p>
                    {c.parts} linked parts · {c.published} published ·{" "}
                    {c.attributes} technical attributes
                  </p>
                  {c.description && <p>{c.description}</p>}
                  <Task
                    key={JSON.stringify(c)}
                    title="Save category changes"
                    op="manage-category"
                    org={org}
                    fixed={{ operation: "edit", id: c.id }}
                    fields={fields(c)}
                  />
                  {c.archived ? (
                    <>
                      <Task
                        title="Restore category"
                        op="manage-category"
                        org={org}
                        fixed={{ operation: "restore", id: c.id }}
                      />
                      <details>
                        <summary>Permanent removal</summary>
                        <p>
                          Only unused archived categories can be removed. Linked
                          parts, technical attributes and unresolved imports
                          prevent removal.
                        </p>
                        <Task
                          title="Delete permanently"
                          op="manage-category"
                          org={org}
                          fixed={{ operation: "delete", id: c.id }}
                          fields={[
                            { key: "confirmation", label: "Type DELETE" },
                          ]}
                        />
                      </details>
                    </>
                  ) : c.parts || c.attributes ? (
                    <p>
                      Linked records protect this category from removal. Review
                      the existing references before attempting removal.
                    </p>
                  ) : (
                    <Task
                      title="Archive unused category"
                      op="manage-category"
                      org={org}
                      fixed={{ operation: "archive", id: c.id }}
                    />
                  )}
                </details>
              ))}
          </section>
        ))}
    </>
  );
}
