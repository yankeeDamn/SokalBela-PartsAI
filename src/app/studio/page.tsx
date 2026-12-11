import Link from "next/link";
import { currentUser } from "@/server/auth";
import { asMember } from "@/server/db";
import { memberships } from "@/server/organizations";
import { Task, type Field } from "@/components/pilot/Forms";
export const dynamic = "force-dynamic";
export default async function Studio({
  searchParams,
}: {
  searchParams: Promise<{ org?: string }>;
}) {
  const u = await currentUser();
  const requested = (await searchParams).org;
  const all = u ? await memberships(u.id) : [];
  const active = all.find((o) => o.id === requested) ?? all[0];
  if (!u || !active)
    return (
      <main id="main" className="content document">
        <h1>Data studio</h1>
        <Link href="/workspace/">Sign in and select an organization</Link>
      </main>
    );
  const data = await asMember(u.id, active.id, async (ctx) => ({
    admin: ctx.grants.some((x) => ["admin", "catalogue"].includes(x)),
    tasks: (
      await ctx.db.query(
        "SELECT id,media_id,task_type,assigned_to,state,label,feedback FROM annotation_tasks ORDER BY created_at DESC LIMIT 100",
      )
    ).rows,
    datasets: (
      await ctx.db.query(
        "SELECT id,name,version FROM datasets ORDER BY created_at DESC LIMIT 50",
      )
    ).rows,
    metrics: (await ctx.db.query("SELECT studio_metrics() AS counts")).rows[0]
      .counts,
  }));
  const field = (key: string, label: string): Field => ({ key, label });
  const options = (...args: string[]) =>
    args.map((name) => ({ name, id: name }));
  const task = (
    op: string,
    title: string,
    fields: Field[],
    fixed: Record<string, string> = {},
  ) => (
    <Task
      op={op}
      title={title}
      org={active.id}
      path="/api/studio"
      fields={fields}
      fixed={{ op, ...fixed }}
    />
  );
  return (
    <main id="main" className="content management-page phase-m-admin">
      <header className="portal-hero">
        <p className="kicker">Data operations</p>
        <h1>Automotive data studio</h1>
        <p>{active.name} · Assign, review and organize approved data.</p>
      </header>
      <nav className="management-nav" aria-label="Data studio navigation">
        <Link href={"/workspace/?org=" + active.id}>Workspace overview</Link>
        <Link href={"/foundation/?org=" + active.id}>Data centre</Link>
        <Link href={"/operations/?org=" + active.id}>Sourcing</Link>
      </nav>
      <nav className="phase-m-steps" aria-label="Annotation workflow">
        {data.admin && <a href="#assign-annotation">1. Assign annotation</a>}
        <a href="#annotation-tasks">2. Work on tasks</a>
        {data.admin && <a href="#dataset-versions">3. Review and export</a>}
      </nav>
      {data.metrics && (
        <dl className="management-grid">
          {Object.entries(data.metrics).map(([k, v]) => (
            <div key={k}>
              <dt>{k.replaceAll("_", " ")}</dt>
              <dd>{String(v)}</dd>
            </div>
          ))}
        </dl>
      )}
      {data.admin && (
        <details className="workspace-panel" id="assign-annotation">
          <summary>Assign an annotation</summary>
          <p>Use an approved image and an authorized annotator membership.</p>
          {task("assign", "Assign task", [
            field("media", "Approved image ID"),
            field("assignee", "Annotator membership ID"),
            {
              key: "type",
              label: "Task",
              options: options(
                "classification",
                "bounding_box",
                "transcription",
                "attribute",
                "quality",
                "document_class",
              ),
            },
          ])}
        </details>
      )}
      <section id="annotation-tasks" className="workspace-panel">
        <h2>Annotation tasks</h2>
        <p>
          {data.tasks.length} tasks shown. Open the relevant image before
          reviewing.
        </p>
      </section>
      {data.tasks.length === 0 && (
        <p className="empty">No annotation tasks are available yet.</p>
      )}
      {data.tasks.map((t) => (
        <article className="workspace-panel" key={t.id}>
          <h3>{t.task_type.replaceAll("_", " ")}</h3>
          <p>
            {t.id} · {t.state}
          </p>
          <Link className="text-link" href={"/api/media/" + t.media_id}>
            View approved image
          </Link>
          <p>
            {t.label} {t.feedback}
          </p>
          {t.assigned_to === u.id &&
            ["assigned", "correction"].includes(t.state) &&
            task(
              "annotate",
              "Submit annotation",
              [
                field("label", "Label or transcription"),
                ...(t.task_type === "bounding_box"
                  ? ["x", "y", "width", "height"].map((k) =>
                      field(k, k + " (0–1)"),
                    )
                  : []),
              ],
              { id: t.id },
            )}
          {data.admin &&
            t.state === "submitted" &&
            t.assigned_to !== u.id &&
            task(
              "decide",
              "Review annotation",
              [
                {
                  key: "decision",
                  label: "Decision",
                  options: options("approved", "correction", "rejected"),
                },
                field("feedback", "Review notes"),
              ],
              { id: t.id },
            )}
        </article>
      ))}
      {data.admin && (
        <details className="workspace-panel" id="dataset-versions">
          <summary>Versioned datasets</summary>
          <p>
            Include only approved annotation tasks and documented guidelines.
          </p>
          {task("dataset", "Create dataset version", [
            field("name", "Dataset name"),
            field("version", "Positive version number"),
            field("guidelines", "Annotation guidelines"),
            field("tasks", "Approved task IDs, comma-separated"),
          ])}
          {data.datasets.map((d) => (
            <p key={d.id}>
              <Link
                href={"/api/studio/export?org=" + active.id + "&id=" + d.id}
              >
                {d.name} v{d.version} · Download JSON
              </Link>
            </p>
          ))}
        </details>
      )}
    </main>
  );
}
