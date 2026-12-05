-- Existing private assemblies remain private. No existing part is modified.
ALTER TABLE epc_assemblies ADD COLUMN public_permission text,
  ADD COLUMN public_attribution text,
  ADD COLUMN published_at timestamptz,
  ADD COLUMN published_by text REFERENCES users;
ALTER TABLE epc_assemblies ADD CONSTRAINT epc_release_complete CHECK (
  (published_at IS NULL AND public_permission IS NULL AND public_attribution IS NULL AND published_by IS NULL)
  OR (published_at IS NOT NULL AND public_permission IS NOT NULL AND published_by IS NOT NULL
    AND public_attribution IS NOT NULL AND length(btrim(public_attribution)) BETWEEN 1 AND 1200
    AND archived_at IS NULL AND length(btrim(public_permission)) BETWEEN 1 AND 1200)
);
GRANT UPDATE(public_permission,public_attribution,published_at,published_by) ON epc_assemblies TO partsai_runtime;

-- Any diagram or mapping revision requires explicit renewed publication.
CREATE FUNCTION epc_clear_release() RETURNS trigger LANGUAGE plpgsql
SET search_path=pg_catalog,public AS $$
BEGIN
  IF NEW.items IS DISTINCT FROM OLD.items OR NEW.archived_at IS DISTINCT FROM OLD.archived_at
    OR NEW.image IS DISTINCT FROM OLD.image OR NEW.title IS DISTINCT FROM OLD.title
    OR NEW.source IS DISTINCT FROM OLD.source OR NEW.rights IS DISTINCT FROM OLD.rights
    OR NEW.manufacturer_id IS DISTINCT FROM OLD.manufacturer_id THEN
    NEW.public_permission := NULL;
    NEW.public_attribution := NULL;
    NEW.published_at := NULL;
    NEW.published_by := NULL;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION epc_clear_release() FROM PUBLIC;
CREATE TRIGGER epc_revision_unpublishes BEFORE UPDATE ON epc_assemblies
  FOR EACH ROW EXECUTE FUNCTION epc_clear_release();

-- Limited placeholder rejection, not a legal verification service.
CREATE FUNCTION epc_display_reference_ok(reference text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,public AS $$
SELECT coalesce(length(btrim(reference)) BETWEEN 1 AND 1200
  AND btrim(reference) !~* '^(publish|yes|ok|approved|authorized|permission|n/a|none)$'
  AND reference !~* '\y(internal|testing|test only|private|pending|unknown|unconfirmed|not authorized|no permission)\y',false)
$$;
REVOKE ALL ON FUNCTION epc_display_reference_ok(text) FROM PUBLIC;

-- Owner-only projection. Do not grant access to the underlying view or table.
-- Match all candidates first so a duplicate cannot be silently resolved.
CREATE VIEW epc_public_links AS
SELECT a.id AS assembly_id,p.id AS part_id,m.name AS manufacturer,
  a.title,i.value->>'item' AS item,p.original_number AS number,p.name,
  i.value->'quantity' AS quantity,i.value->'wear' AS wear,
  i.value->'points' AS points
FROM public.epc_assemblies a
JOIN public.manufacturers m ON m.id=a.manufacturer_id AND m.archived_at IS NULL
CROSS JOIN LATERAL jsonb_array_elements(a.items) i(value)
JOIN LATERAL (
  SELECT candidate.id,candidate.original_number,candidate.name,candidate.state,candidate.permission,
    count(*) OVER () AS matches
  FROM public.parts candidate
  WHERE candidate.owner_org=a.org_id AND candidate.manufacturer_id=a.manufacturer_id
    AND lower(candidate.original_number)=lower(i.value->>'number')
    AND coalesce(i.value->>'number','')<>''
) p ON p.matches=1 AND p.state='published' AND public.epc_display_reference_ok(p.permission)
WHERE a.archived_at IS NULL AND a.published_at IS NOT NULL
  AND public.epc_display_reference_ok(a.public_permission);
REVOKE ALL ON epc_public_links FROM PUBLIC,partsai_runtime;

CREATE FUNCTION epc_related_assemblies(anchor uuid)
RETURNS TABLE(id uuid,title text,manufacturer text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
SELECT DISTINCT l.assembly_id,l.title,l.manufacturer
FROM public.epc_public_links l WHERE l.part_id=anchor
ORDER BY l.title,l.assembly_id LIMIT 20
$$;
REVOKE ALL ON FUNCTION epc_related_assemblies(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION epc_related_assemblies(uuid) TO partsai_runtime;

CREATE FUNCTION epc_customer_assembly(target uuid)
RETURNS TABLE(id uuid,title text,manufacturer text,source text,image bytea,items jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
SELECT a.id,a.title,m.name,a.public_attribution,a.image,
  (SELECT jsonb_agg(jsonb_build_object('item',l.item,'part_id',l.part_id,
    'number',l.number,'name',l.name,'quantity',l.quantity,'wear',l.wear,'points',l.points)
    ORDER BY l.item) FROM public.epc_public_links l WHERE l.assembly_id=a.id)
FROM public.epc_assemblies a
JOIN public.manufacturers m ON m.id=a.manufacturer_id
WHERE a.id=target AND EXISTS(SELECT 1 FROM public.epc_public_links l WHERE l.assembly_id=a.id)
$$;
REVOKE ALL ON FUNCTION epc_customer_assembly(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION epc_customer_assembly(uuid) TO partsai_runtime;
