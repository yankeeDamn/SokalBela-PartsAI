-- Keep canonical diagram and component records intact until mapping is complete.
ALTER TABLE epc_assemblies
  ADD COLUMN replacement_image bytea,
  ADD COLUMN replacement_data jsonb,
  ADD CONSTRAINT epc_replacement_private CHECK (
    (replacement_image IS NULL AND replacement_data IS NULL)
    OR (replacement_image IS NOT NULL AND replacement_data IS NOT NULL
      AND octet_length(replacement_image) BETWEEN 1 AND 3000000
      AND jsonb_typeof(replacement_data)='object'
      AND published_at IS NULL)
  );
GRANT UPDATE(replacement_image,replacement_data) ON epc_assemblies TO partsai_runtime;

-- Existing RLS policies scope both the canonical image and the saved draft.
-- A pending draft cannot coexist with a customer release, even via an older API.
CREATE FUNCTION epc_protect_pending_replacement() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
  IF OLD.replacement_data IS NOT NULL AND NEW.replacement_data IS NOT NULL
    AND (NEW.items IS DISTINCT FROM OLD.items OR NEW.image IS DISTINCT FROM OLD.image
      OR NEW.source IS DISTINCT FROM OLD.source OR NEW.rights IS DISTINCT FROM OLD.rights
      OR NEW.manufacturer_id IS DISTINCT FROM OLD.manufacturer_id) THEN
    RAISE EXCEPTION 'Complete replacement mapping before editing the canonical diagram'
      USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION epc_protect_pending_replacement() FROM PUBLIC;
CREATE TRIGGER epc_pending_replacement_guard BEFORE UPDATE ON epc_assemblies
  FOR EACH ROW EXECUTE FUNCTION epc_protect_pending_replacement();
