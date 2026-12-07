-- Reuse the existing admin-only RLS policies and publication withdrawal trigger.
GRANT UPDATE(image,source,rights) ON epc_assemblies TO partsai_runtime;

-- Preserve the existing public eligibility projection. Expose only the optional
-- visual region of an already eligible component, never private item notes.
CREATE OR REPLACE FUNCTION epc_customer_assembly(target uuid)
RETURNS TABLE(id uuid,title text,manufacturer text,source text,image bytea,items jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
SELECT a.id,a.title,m.name,a.public_attribution,a.image,
  (SELECT jsonb_agg(jsonb_build_object('item',l.item,'part_id',l.part_id,
    'number',l.number,'name',l.name,'quantity',l.quantity,'wear',l.wear,'points',l.points)
    || CASE WHEN jsonb_typeof(i.value->'region')='object'
       THEN jsonb_build_object('region',i.value->'region') ELSE '{}'::jsonb END
    ORDER BY l.item)
    FROM public.epc_public_links l
    JOIN LATERAL jsonb_array_elements(a.items) i(value) ON i.value->>'item'=l.item
    WHERE l.assembly_id=a.id)
FROM public.epc_assemblies a
JOIN public.manufacturers m ON m.id=a.manufacturer_id
WHERE a.id=target AND EXISTS(SELECT 1 FROM public.epc_public_links l WHERE l.assembly_id=a.id)
$$;
REVOKE ALL ON FUNCTION epc_customer_assembly(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION epc_customer_assembly(uuid) TO partsai_runtime;
