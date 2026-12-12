CREATE TABLE photo_reviewers(
 part_id uuid PRIMARY KEY REFERENCES parts,
 reviewer text NOT NULL REFERENCES users,
 assigned_by text NOT NULL REFERENCES users,
 assigned_at timestamptz NOT NULL DEFAULT now(),
 CHECK(reviewer<>assigned_by)
);
ALTER TABLE photo_reviewers ENABLE ROW LEVEL SECURITY;
CREATE POLICY photo_assignment_read ON photo_reviewers FOR SELECT USING(
 reviewer=actor_id() OR EXISTS(SELECT 1 FROM parts p WHERE p.id=part_id AND p.owner_org=active_org()));
CREATE POLICY photo_assignment_add ON photo_reviewers FOR INSERT WITH CHECK(
 platform_access('admin') AND assigned_by=actor_id() AND EXISTS(
 SELECT 1 FROM parts p WHERE p.id=part_id AND p.owner_org=active_org() AND p.state='published'
 AND p.reviewer IS NULL AND p.contributor<>photo_reviewers.reviewer));
GRANT SELECT,INSERT ON photo_reviewers TO partsai_runtime;
CREATE FUNCTION photo_reviewer(p parts) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT coalesce(p.reviewer, (SELECT a.reviewer FROM photo_reviewers a WHERE a.part_id=p.id AND p.state='published'))
$$;
REVOKE ALL ON FUNCTION photo_reviewer(parts) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION photo_reviewer(parts) TO partsai_runtime;
ALTER POLICY media_review ON part_media USING(platform_access('verifier') AND contributor<>actor_id()
 AND EXISTS(SELECT 1 FROM parts p WHERE p.id=part_id AND photo_reviewer(p)=actor_id()));
-- Apply before deploying the new image controls. Retain originals and decisions.
ALTER TABLE part_media ADD COLUMN removed_at timestamptz,
  ADD COLUMN is_primary boolean NOT NULL DEFAULT false,
  ADD COLUMN quality_warning text,
  ADD CONSTRAINT primary_visible CHECK (NOT is_primary OR (approved_at IS NOT NULL AND removed_at IS NULL));
CREATE UNIQUE INDEX one_primary_photo ON part_media(part_id) WHERE is_primary;
GRANT UPDATE(removed_at,is_primary) ON part_media TO partsai_runtime;
ALTER POLICY media_read ON part_media USING(owner_org=active_org() OR EXISTS(
 SELECT 1 FROM parts p WHERE p.id=part_id AND ((p.state='published' AND approved_at IS NOT NULL AND removed_at IS NULL) OR photo_reviewer(p)=actor_id())
) OR platform_access('catalogue'));

CREATE TABLE photo_changes(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 media_id uuid NOT NULL REFERENCES part_media,
 replacement uuid UNIQUE REFERENCES part_media,
 operation text NOT NULL CHECK(operation IN ('remove','restore','primary','replace')),
 reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 300),
 requester text NOT NULL REFERENCES users,
 requested_at timestamptz NOT NULL DEFAULT now(),
 decision text CHECK(decision IN ('approve','reject')),
 decided_by text REFERENCES users,
 decided_at timestamptz,
 CHECK((operation='replace')=(replacement IS NOT NULL)),
 CHECK(requester<>decided_by),
 CHECK((decision IS NULL)=(decided_by IS NULL) AND (decision IS NULL)=(decided_at IS NULL))
);
CREATE UNIQUE INDEX one_photo_request ON photo_changes(media_id) WHERE decision IS NULL;
ALTER TABLE photo_changes ENABLE ROW LEVEL SECURITY;
CREATE POLICY photo_history ON photo_changes FOR SELECT USING(EXISTS(
 SELECT 1 FROM part_media m JOIN parts p ON p.id=m.part_id
 WHERE m.id=media_id AND (m.owner_org=active_org() OR photo_reviewer(p)=actor_id())));
CREATE POLICY photo_propose ON photo_changes FOR INSERT WITH CHECK(requester=actor_id() AND decision IS NULL AND EXISTS(
 SELECT 1 FROM part_media m WHERE m.id=media_id AND m.owner_org=active_org()));
CREATE POLICY photo_decide ON photo_changes FOR UPDATE USING(decision IS NULL AND requester<>actor_id() AND platform_access('verifier') AND EXISTS(
 SELECT 1 FROM part_media m JOIN parts p ON p.id=m.part_id WHERE m.id=media_id AND photo_reviewer(p)=actor_id()))
 WITH CHECK(decided_by=actor_id() AND decision IS NOT NULL);
GRANT SELECT,INSERT ON photo_changes TO partsai_runtime;
GRANT UPDATE(decision,decided_by,decided_at) ON photo_changes TO partsai_runtime;
