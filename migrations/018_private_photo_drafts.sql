-- Only the original administrator may retire or reinstate an ordinary
-- unapproved upload. The API additionally excludes files tied to replacement decisions.
CREATE POLICY media_admin_own_draft ON part_media FOR UPDATE TO partsai_runtime
USING (
  owner_org=active_org() AND contributor=actor_id() AND platform_access('admin')
  AND approved_at IS NULL AND reviewer IS NULL AND NOT is_primary
)
WITH CHECK (
  owner_org=active_org() AND contributor=actor_id() AND platform_access('admin')
  AND approved_at IS NULL AND reviewer IS NULL AND NOT is_primary
);
