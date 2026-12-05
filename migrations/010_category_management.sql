-- Keep existing category IDs and references. Group labels are navigation metadata.
ALTER TABLE categories ADD COLUMN group_name text NOT NULL DEFAULT 'Other';
ALTER TABLE categories ADD COLUMN description text NOT NULL DEFAULT '';
ALTER TABLE categories ADD COLUMN archived_at timestamptz;
ALTER TABLE categories ADD CONSTRAINT category_group_length CHECK (length(btrim(group_name)) BETWEEN 1 AND 160);
ALTER TABLE categories ADD CONSTRAINT category_description_length CHECK (length(description) <= 500);
CREATE UNIQUE INDEX category_name_casefold ON categories(lower(name));
CREATE INDEX categories_group ON categories(group_name,name);

UPDATE categories SET group_name=CASE
  WHEN name IN ('Axle assemblies','Trailer axles','Wheel hubs','Wheel bearings','Oil seals') THEN 'Axle Systems'
  WHEN name IN ('Brake drums','Brake shoes','Brake linings','Brake chambers','Air brake valves') THEN 'Brake Systems'
  WHEN name IN ('Suspension systems','Leaf springs','Suspension bushes','Torque rods') THEN 'Suspension Systems'
  WHEN name IN ('Tipping cylinders','Hydraulic seal kits','Hydraulic pumps','Hydraulic valves') THEN 'Hydraulic Systems'
  WHEN name IN ('Fifth wheels','Kingpins','Trailer landing legs') THEN 'Trailer Components'
  WHEN name IN ('Air line connectors','Air pipes','Air dryers','Air fittings') THEN 'Air Systems'
  ELSE group_name END;

-- A category may never acquire a new part or attribute while archived.
-- The row lock serializes assignment with category removal/archival.
CREATE FUNCTION require_active_category() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE inactive boolean;
BEGIN
  IF TG_OP='UPDATE' THEN
    IF NEW.category_id=OLD.category_id THEN RETURN NEW; END IF;
  END IF;
  SELECT archived_at IS NOT NULL INTO inactive FROM public.categories
    WHERE id=NEW.category_id FOR SHARE;
  IF NOT FOUND OR inactive THEN
    RAISE EXCEPTION 'Choose an active category' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END
$$;
-- Locking a row requires UPDATE privilege. Execute the trigger as its owner,
-- without granting general category mutation rights to the runtime login.
ALTER FUNCTION require_active_category() SECURITY DEFINER;
REVOKE ALL ON FUNCTION require_active_category() FROM PUBLIC;
CREATE TRIGGER parts_active_category BEFORE INSERT OR UPDATE OF category_id ON parts
  FOR EACH ROW EXECUTE FUNCTION require_active_category();
CREATE TRIGGER attributes_active_category BEFORE INSERT OR UPDATE OF category_id ON category_attributes
  FOR EACH ROW EXECUTE FUNCTION require_active_category();

-- Only platform administrators can change master category metadata.
-- A definer checks dependencies across organizations without exposing import payloads.
CREATE FUNCTION admin_category_change(operation text,target uuid,new_name text,new_group text,new_description text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE current_category public.categories%ROWTYPE;
DECLARE result_id uuid;
DECLARE unresolved boolean;
BEGIN
  IF NOT public.platform_access('admin') THEN
    RAISE EXCEPTION 'Platform administrator required' USING ERRCODE='42501';
  END IF;
  IF operation IN ('create','edit') THEN
    IF new_name IS NULL OR length(btrim(new_name)) NOT BETWEEN 1 AND 160 OR
      new_group IS NULL OR length(btrim(new_group)) NOT BETWEEN 1 AND 160 OR
      new_description IS NULL OR length(new_description)>500 THEN
      RAISE EXCEPTION 'Invalid category metadata' USING ERRCODE='23514';
    END IF;
  END IF;
  IF operation='create' THEN
    INSERT INTO public.categories(name,group_name,description)
      VALUES(btrim(new_name),btrim(new_group),new_description) RETURNING id INTO result_id;
    RETURN result_id;
  END IF;
  SELECT * INTO current_category FROM public.categories WHERE id=target FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Category unavailable' USING ERRCODE='P0001'; END IF;
  SELECT EXISTS(SELECT 1 FROM public.import_rows
    WHERE status IN ('pending','error') AND lower(payload->>'category')=lower(current_category.name))
    INTO unresolved;
  IF operation='edit' THEN
    IF unresolved AND lower(btrim(new_name))<>lower(current_category.name) THEN
      RAISE EXCEPTION 'Resolve pending or failed imports before renaming' USING ERRCODE='P0001';
    END IF;
    UPDATE public.categories SET name=btrim(new_name),group_name=btrim(new_group),description=new_description WHERE id=target;
  ELSIF operation IN ('archive','delete') THEN
    IF EXISTS(SELECT 1 FROM public.parts WHERE category_id=target)
      OR EXISTS(SELECT 1 FROM public.category_attributes WHERE category_id=target)
      OR unresolved THEN
      RAISE EXCEPTION 'Category has linked parts, attributes or unresolved imports' USING ERRCODE='P0001';
    END IF;
    IF operation='archive' THEN
      UPDATE public.categories SET archived_at=COALESCE(archived_at,now()) WHERE id=target;
    ELSE
      IF current_category.archived_at IS NULL THEN
        RAISE EXCEPTION 'Archive the unused category before deleting' USING ERRCODE='P0001';
      END IF;
      DELETE FROM public.categories WHERE id=target;
    END IF;
  ELSIF operation='restore' THEN
    UPDATE public.categories SET archived_at=NULL WHERE id=target;
  ELSE
    RAISE EXCEPTION 'Unknown category operation' USING ERRCODE='23514';
  END IF;
  RETURN target;
END
$$;
REVOKE ALL ON FUNCTION admin_category_change(text,uuid,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_category_change(text,uuid,text,text,text) TO partsai_runtime;
