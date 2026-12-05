# Super Admin direct identity publication

The owner requested a simpler identity publication workflow without a separate reviewer account. This change intentionally relaxes independent identity review for an explicit Super Admin action, not for other roles or technical evidence.

Open Spare Parts Management, select an unassigned draft or submitted part belonging to the selected workspace, and expand Publish without independent reviewer (Super Admin). Enter the actual confirmed public display permission reference and type PUBLISH. The operation is audited, checks for published normalized-number collisions, and leaves the reviewer null. The public search, detail, comparison and camera results distinguish identities with no independent review recorded. It does not create a review record, approve images or technical claims, or alter their existing independent evidence workflow.

The existing independent review path remains available. Both publication paths reject common internal/private/testing/pending permission notes. This is a limited textual check, not legal verification; the administrator must verify the actual authorization. The JOST internal-test records remain unpublished unless actual permission is confirmed and a user explicitly publishes a part. No existing records are changed by deploying this code. No additional schema migration is required.

Staging-only release gate: complete CI and verify signed-in publication using an authorized fixture, verify public search and status labels, and confirm internal-test records stay private. No merge, production promotion or paid services.
