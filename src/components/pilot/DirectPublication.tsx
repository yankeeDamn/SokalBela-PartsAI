import { Task } from "./Forms";

export function DirectPublication({
  org,
  part,
}: {
  org: string;
  part: string;
}) {
  return (
    <details className="workspace-panel">
      <summary>Publish without independent reviewer (Super Admin)</summary>
      <p>
        Publish the identity only after checking the original source and
        obtaining public display rights. Customers will see that independent
        identity review is not recorded. Internal testing notes are not
        permission. Images and technical claims still require independent
        approval.
      </p>
      <Task
        title="Publish identity as Super Admin"
        confirmation="The identity and its admin publication label will become visible in the public catalogue."
        op="admin-direct-publish"
        org={org}
        fixed={{ id: part }}
        fields={[
          {
            key: "permission",
            label: "Confirmed public display permission reference",
          },
          { key: "confirmation", label: "Type PUBLISH to confirm" },
        ]}
      />
    </details>
  );
}
