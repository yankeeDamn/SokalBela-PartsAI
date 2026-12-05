-- Preserve all manufacturer, brand and vehicle IDs and existing relationships.
ALTER TABLE manufacturers ADD COLUMN archived_at timestamptz;
ALTER TABLE brands ADD COLUMN archived_at timestamptz;
ALTER TABLE vehicle_models ADD COLUMN archived_at timestamptz;
CREATE UNIQUE INDEX manufacturers_casefold ON manufacturers(lower(name));
CREATE UNIQUE INDEX brands_casefold ON brands(lower(name));
CREATE UNIQUE INDEX vehicle_models_casefold ON vehicle_models(manufacturer_id,lower(name));

-- Prevent old API paths and concurrent imports assigning archived identities.
CREATE FUNCTION require_active_manufacturer() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE inactive boolean;
BEGIN
  IF NEW.manufacturer_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP='UPDATE' THEN
    IF NEW.manufacturer_id IS NOT DISTINCT FROM OLD.manufacturer_id THEN RETURN NEW; END IF;
  END IF;
  SELECT archived_at IS NOT NULL INTO inactive FROM public.manufacturers
    WHERE id=NEW.manufacturer_id FOR SHARE;
  IF NOT FOUND OR inactive THEN
    RAISE EXCEPTION 'Choose an active manufacturer' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION require_active_manufacturer() FROM PUBLIC;
CREATE TRIGGER parts_active_manufacturer BEFORE INSERT OR UPDATE OF manufacturer_id ON parts
  FOR EACH ROW EXECUTE FUNCTION require_active_manufacturer();
CREATE TRIGGER brands_active_manufacturer BEFORE INSERT OR UPDATE OF manufacturer_id ON brands
  FOR EACH ROW EXECUTE FUNCTION require_active_manufacturer();
CREATE TRIGGER models_active_manufacturer BEFORE INSERT OR UPDATE OF manufacturer_id ON vehicle_models
  FOR EACH ROW EXECUTE FUNCTION require_active_manufacturer();

CREATE FUNCTION require_active_vehicle_model() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE target uuid;
  inactive boolean;
BEGIN
  IF TG_TABLE_NAME='vehicle_variants' THEN target:=NEW.model_id;
  ELSE target:=NEW.vehicle_model; END IF;
  IF target IS NULL THEN RETURN NEW; END IF;
  SELECT archived_at IS NOT NULL INTO inactive FROM public.vehicle_models
    WHERE id=target FOR SHARE;
  IF NOT FOUND OR inactive THEN
    RAISE EXCEPTION 'Choose an active vehicle model' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION require_active_vehicle_model() FROM PUBLIC;
CREATE TRIGGER variants_active_model BEFORE INSERT OR UPDATE OF model_id ON vehicle_variants
  FOR EACH ROW EXECUTE FUNCTION require_active_vehicle_model();
CREATE TRIGGER claims_active_model BEFORE INSERT OR UPDATE OF vehicle_model ON part_claims
  FOR EACH ROW EXECUTE FUNCTION require_active_vehicle_model();

-- This deliberately has no delete or cascade operation.
CREATE FUNCTION admin_manufacturer_change(entity text,operation text,target uuid,new_name text,parent uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE result_id uuid;
  existing_name text;
  existing_parent uuid;
  inactive boolean;
  linked boolean;
BEGIN
  IF NOT public.platform_access('admin') THEN
    RAISE EXCEPTION 'Platform administrator required' USING ERRCODE='42501';
  END IF;
  IF entity NOT IN ('manufacturer','brand','vehicle') OR
     operation NOT IN ('create','edit','archive','restore') THEN
    RAISE EXCEPTION 'Unknown master data operation' USING ERRCODE='23514';
  END IF;
  IF operation IN ('create','edit') AND
    (new_name IS NULL OR length(btrim(new_name)) NOT BETWEEN 1 AND 160) THEN
    RAISE EXCEPTION 'Enter a valid name' USING ERRCODE='23514';
  END IF;
  IF operation='create' THEN
    IF entity='manufacturer' THEN
      INSERT INTO public.manufacturers(name) VALUES(btrim(new_name)) RETURNING id INTO result_id;
    ELSIF entity='brand' THEN
      IF parent IS NULL THEN RAISE EXCEPTION 'Choose a manufacturer' USING ERRCODE='23514'; END IF;
      INSERT INTO public.brands(name,manufacturer_id) VALUES(btrim(new_name),parent) RETURNING id INTO result_id;
    ELSE
      INSERT INTO public.vehicle_models(name,manufacturer_id) VALUES(btrim(new_name),parent) RETURNING id INTO result_id;
    END IF;
    RETURN result_id;
  END IF;
  IF entity='manufacturer' THEN
    SELECT name,archived_at IS NOT NULL INTO existing_name,inactive
      FROM public.manufacturers WHERE id=target FOR UPDATE;
  ELSIF entity='brand' THEN
    SELECT name,manufacturer_id,archived_at IS NOT NULL INTO existing_name,existing_parent,inactive
      FROM public.brands WHERE id=target FOR UPDATE;
  ELSE
    SELECT name,manufacturer_id,archived_at IS NOT NULL INTO existing_name,existing_parent,inactive
      FROM public.vehicle_models WHERE id=target FOR UPDATE;
  END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'Master record unavailable' USING ERRCODE='P0001'; END IF;
  IF entity='manufacturer' THEN
    SELECT EXISTS(SELECT 1 FROM public.parts WHERE manufacturer_id=target)
      OR EXISTS(SELECT 1 FROM public.brands WHERE manufacturer_id=target)
      OR EXISTS(SELECT 1 FROM public.vehicle_models WHERE manufacturer_id=target)
      OR EXISTS(SELECT 1 FROM public.import_rows WHERE status IN ('pending','error')
        AND lower(payload->>'manufacturer')=lower(existing_name)) INTO linked;
  ELSIF entity='vehicle' THEN
    SELECT EXISTS(SELECT 1 FROM public.vehicle_variants WHERE model_id=target)
      OR EXISTS(SELECT 1 FROM public.part_claims WHERE vehicle_model=target) INTO linked;
  ELSE
    linked:=false;
  END IF;
  IF operation='edit' THEN
    IF inactive THEN RAISE EXCEPTION 'Restore this record before editing' USING ERRCODE='P0001'; END IF;
    IF linked AND (existing_name<>btrim(new_name) OR
      (entity='vehicle' AND parent IS DISTINCT FROM existing_parent)) THEN
      RAISE EXCEPTION 'Linked records require a reviewed identity correction' USING ERRCODE='P0001';
    END IF;
    IF entity='manufacturer' THEN
      UPDATE public.manufacturers SET name=btrim(new_name) WHERE id=target;
    ELSIF entity='brand' THEN
      IF parent IS NULL THEN RAISE EXCEPTION 'Choose a manufacturer' USING ERRCODE='23514'; END IF;
      UPDATE public.brands SET name=btrim(new_name),manufacturer_id=parent WHERE id=target;
    ELSE
      UPDATE public.vehicle_models SET name=btrim(new_name),manufacturer_id=parent WHERE id=target;
    END IF;
  ELSIF operation='archive' THEN
    IF linked THEN RAISE EXCEPTION 'Linked records or unresolved imports prevent archival' USING ERRCODE='P0001'; END IF;
    IF entity='manufacturer' THEN
      UPDATE public.manufacturers SET archived_at=COALESCE(archived_at,now()) WHERE id=target;
    ELSIF entity='brand' THEN
      UPDATE public.brands SET archived_at=COALESCE(archived_at,now()) WHERE id=target;
    ELSE
      UPDATE public.vehicle_models SET archived_at=COALESCE(archived_at,now()) WHERE id=target;
    END IF;
  ELSE
    IF entity<>'manufacturer' AND existing_parent IS NOT NULL THEN
      PERFORM 1 FROM public.manufacturers WHERE id=existing_parent AND archived_at IS NULL FOR SHARE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Restore the parent manufacturer first' USING ERRCODE='P0001'; END IF;
    END IF;
    IF entity='manufacturer' THEN UPDATE public.manufacturers SET archived_at=NULL WHERE id=target;
    ELSIF entity='brand' THEN UPDATE public.brands SET archived_at=NULL WHERE id=target;
    ELSE UPDATE public.vehicle_models SET archived_at=NULL WHERE id=target; END IF;
  END IF;
  RETURN target;
END;
$$;
REVOKE ALL ON FUNCTION admin_manufacturer_change(text,text,uuid,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_manufacturer_change(text,text,uuid,text,uuid) TO partsai_runtime;
