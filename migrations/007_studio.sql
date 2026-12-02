CREATE TABLE annotation_tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),media_id uuid NOT NULL REFERENCES part_media,assigned_to text NOT NULL REFERENCES users,created_by text NOT NULL REFERENCES users,task_type text NOT NULL,state text NOT NULL DEFAULT 'assigned',label text,geometry jsonb,reviewer text REFERENCES users,feedback text,created_at timestamptz NOT NULL DEFAULT now(),CHECK(reviewer IS NULL OR reviewer<>assigned_to));
CREATE TABLE datasets(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL,version integer NOT NULL CHECK(version>0),guidelines text NOT NULL,created_by text NOT NULL REFERENCES users,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(name,version));
CREATE TABLE dataset_items(dataset_id uuid REFERENCES datasets,task_id uuid REFERENCES annotation_tasks,PRIMARY KEY(dataset_id,task_id));
ALTER TABLE annotation_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY scoped_tasks ON annotation_tasks USING(assigned_to=actor_id() OR platform_access('catalogue')) WITH CHECK(assigned_to=actor_id() OR platform_access('catalogue'));
ALTER TABLE datasets ENABLE ROW LEVEL SECURITY;
CREATE POLICY studio_datasets ON datasets USING(platform_access('catalogue'));
ALTER TABLE dataset_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY studio_items ON dataset_items USING(platform_access('catalogue'));
GRANT SELECT,INSERT,UPDATE ON annotation_tasks TO partsai_runtime;
GRANT SELECT,INSERT ON datasets,dataset_items TO partsai_runtime;
CREATE FUNCTION studio_metrics() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT CASE WHEN public.platform_access('admin') THEN jsonb_build_object('Users',(SELECT count(*) FROM public.users),'Organizations',(SELECT count(*) FROM public.organizations),'Workshops',(SELECT count(*) FROM public.organizations WHERE kind='workshop'),'Suppliers',(SELECT count(*) FROM public.organizations WHERE kind='supplier'),'Published parts',(SELECT count(*) FROM public.parts WHERE state='published'),'Pending reviews',(SELECT count(*) FROM public.parts WHERE state IN ('submitted','under_review')),'Rejected parts',(SELECT count(*) FROM public.parts WHERE state='rejected'),'Imports',(SELECT count(*) FROM public.import_jobs),'RFQs',(SELECT count(*) FROM public.rfqs),'Purchase orders',(SELECT count(*) FROM public.purchase_orders)) END
$$;
REVOKE ALL ON FUNCTION studio_metrics() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION studio_metrics() TO partsai_runtime;
