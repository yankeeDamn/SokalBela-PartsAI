-- Additive exact-part directory; preserve the existing two-argument directory.
CREATE FUNCTION part_supplier_directory(target uuid, region_query text)
RETURNS TABLE(supplier_name text,region text,category text,product text,availability text,updated_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
SELECT o.name,o.region,c.name,p.name,
  CASE WHEN l.updated_at<now()-interval '7 days' THEN 'Update required'
       WHEN l.stock>0 THEN 'Supplier-reported available'
       ELSE 'Supplier-reported unavailable' END,l.updated_at
FROM public.listings l
JOIN public.parts p ON p.id=l.part_id AND p.state='published'
JOIN public.organizations o ON o.id=l.supplier AND o.kind='supplier' AND o.verified
JOIN public.categories c ON c.id=p.category_id
WHERE p.id=target AND (region_query='' OR lower(o.region)=lower(region_query))
ORDER BY l.updated_at DESC,l.id LIMIT 100
$$;
REVOKE ALL ON FUNCTION part_supplier_directory(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION part_supplier_directory(uuid,text) TO partsai_runtime;
