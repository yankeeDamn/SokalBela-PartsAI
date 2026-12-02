CREATE TABLE listings(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),supplier uuid NOT NULL REFERENCES organizations,part_id uuid NOT NULL REFERENCES parts,stock integer NOT NULL CHECK(stock>=0),unit_paise bigint NOT NULL CHECK(unit_paise>=0),currency char(3) NOT NULL DEFAULT 'INR',updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(supplier,part_id));
ALTER TABLE listings ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_stock ON listings USING(supplier=active_org()) WITH CHECK(supplier=active_org());
CREATE TABLE supplier_evidence(org_id uuid PRIMARY KEY REFERENCES organizations, reference text NOT NULL,contact text NOT NULL,updated_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE supplier_evidence ENABLE ROW LEVEL SECURITY;
CREATE POLICY scoped_evidence ON supplier_evidence USING(org_id=active_org() OR platform_access('catalogue')) WITH CHECK(org_id=active_org());
GRANT SELECT,INSERT,UPDATE ON supplier_evidence TO partsai_runtime;
GRANT SELECT,INSERT,UPDATE ON listings TO partsai_runtime;
ALTER TABLE supplier_evidence ADD COLUMN address text, ADD COLUMN gstin text;
CREATE FUNCTION supplier_directory(region_query text, category_query text)
RETURNS TABLE(supplier_name text,region text,category text,product text,availability text,updated_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
SELECT o.name,o.region,c.name,p.name,CASE WHEN l.updated_at<now()-interval '7 days' THEN 'Update required' WHEN l.stock>0 THEN 'Supplier-reported available' ELSE 'Supplier-reported unavailable' END,l.updated_at
FROM public.listings l JOIN public.parts p ON p.id=l.part_id AND p.state='published' JOIN public.organizations o ON o.id=l.supplier AND o.verified JOIN public.categories c ON c.id=p.category_id
WHERE (region_query='' OR lower(o.region)=lower(region_query)) AND (category_query='' OR lower(c.name)=lower(category_query))
ORDER BY l.updated_at DESC,l.id LIMIT 100
$$;
REVOKE ALL ON FUNCTION supplier_directory(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION supplier_directory(text,text) TO partsai_runtime;
