CREATE TABLE service_enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations,
  actor text NOT NULL REFERENCES users,
  service text NOT NULL CHECK (service IN ('digitisation','supplier-support','enterprise-data')),
  brief text NOT NULL CHECK (length(brief) BETWEEN 1 AND 1200),
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','quoted','closed')),
  fee_inr numeric(12,2) CHECK (fee_inr >= 0),
  proposal text CHECK (length(proposal) BETWEEN 1 AND 1200),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((fee_inr IS NULL) = (proposal IS NULL)),
  CHECK (status <> 'quoted' OR fee_inr IS NOT NULL)
);
CREATE UNIQUE INDEX service_open_per_org ON service_enquiries(org_id, service) WHERE status <> 'closed';
CREATE INDEX service_enquiries_recent ON service_enquiries(updated_at DESC, id);
ALTER TABLE service_enquiries ENABLE ROW LEVEL SECURITY;
CREATE POLICY enquiry_read ON service_enquiries FOR SELECT USING (
  platform_access('admin') OR (org_id=active_org() AND EXISTS (
    SELECT 1 FROM organization_memberships WHERE user_id=actor_id() AND org_id=active_org() AND role='owner'
  ))
);
CREATE POLICY enquiry_submit ON service_enquiries FOR INSERT WITH CHECK (
  org_id=active_org() AND actor=actor_id() AND status='requested' AND fee_inr IS NULL AND proposal IS NULL AND
  EXISTS (SELECT 1 FROM organization_memberships WHERE user_id=actor_id() AND org_id=active_org() AND role='owner')
);
CREATE POLICY enquiry_manage ON service_enquiries FOR UPDATE USING (platform_access('admin')) WITH CHECK (platform_access('admin'));
GRANT SELECT, INSERT(org_id,actor,service,brief), UPDATE(status,fee_inr,proposal,updated_at) ON service_enquiries TO partsai_runtime;
