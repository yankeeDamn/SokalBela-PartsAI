-- Private assembly diagrams are separate from published parts and media.
CREATE TABLE epc_assemblies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations,
  manufacturer_id uuid NOT NULL REFERENCES manufacturers,
  contributor text NOT NULL REFERENCES users,
  title text NOT NULL CHECK(length(title) BETWEEN 1 AND 160),
  source text NOT NULL CHECK(length(source) BETWEEN 1 AND 1200),
  rights text NOT NULL CHECK(length(rights) BETWEEN 1 AND 1200),
  image bytea NOT NULL CHECK(octet_length(image) BETWEEN 1 AND 3000000),
  items jsonb NOT NULL CHECK(jsonb_typeof(items)='array' AND jsonb_array_length(items) BETWEEN 1 AND 250),
  archived_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX epc_assemblies_org ON epc_assemblies(org_id,created_at DESC);
ALTER TABLE epc_assemblies ENABLE ROW LEVEL SECURITY;
CREATE POLICY epc_read ON epc_assemblies FOR SELECT
  USING (org_id=active_org() AND platform_access('admin'));
CREATE POLICY epc_insert ON epc_assemblies FOR INSERT
  WITH CHECK (org_id=active_org() AND contributor=actor_id() AND platform_access('admin') AND archived_at IS NULL);
CREATE POLICY epc_update ON epc_assemblies FOR UPDATE
  USING (org_id=active_org() AND platform_access('admin'))
  WITH CHECK (org_id=active_org() AND platform_access('admin'));
GRANT SELECT,INSERT(org_id,manufacturer_id,contributor,title,source,rights,image,items),
  UPDATE(items,archived_at,updated_at) ON epc_assemblies TO partsai_runtime;
