CREATE TABLE rfqs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),buyer uuid NOT NULL REFERENCES organizations,part_id uuid NOT NULL REFERENCES parts,quantity integer NOT NULL CHECK(quantity>0),region text NOT NULL,required_by date,requirements text NOT NULL DEFAULT '',status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','quoted','accepted','cancelled')),created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE invitations(rfq_id uuid NOT NULL REFERENCES rfqs,buyer uuid NOT NULL REFERENCES organizations,supplier uuid NOT NULL REFERENCES organizations,PRIMARY KEY(rfq_id,supplier));
CREATE TABLE quotations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),rfq_id uuid NOT NULL,supplier uuid NOT NULL,buyer uuid NOT NULL REFERENCES organizations,unit_paise bigint NOT NULL CHECK(unit_paise>=0),quantity integer NOT NULL CHECK(quantity>0),tax_bps integer NOT NULL CHECK(tax_bps BETWEEN 0 AND 10000),shipping_paise bigint NOT NULL CHECK(shipping_paise>=0),currency char(3) NOT NULL DEFAULT 'INR',valid_until date NOT NULL,delivery_days integer NOT NULL CHECK(delivery_days>=0),warranty text NOT NULL,terms text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),FOREIGN KEY(rfq_id,supplier) REFERENCES invitations(rfq_id,supplier));
CREATE TABLE purchase_orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),rfq_id uuid NOT NULL UNIQUE REFERENCES rfqs,quote_id uuid NOT NULL UNIQUE REFERENCES quotations,buyer uuid NOT NULL REFERENCES organizations,supplier uuid NOT NULL REFERENCES organizations,status text NOT NULL DEFAULT 'confirmed' CHECK(status IN ('confirmed','processing','dispatched','delivered','received','disputed','cancelled')),created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE order_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),order_id uuid NOT NULL REFERENCES purchase_orders, actor text NOT NULL REFERENCES users,status text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX rfq_buyer ON rfqs(buyer,created_at DESC);
CREATE INDEX invited_supplier ON invitations(supplier,rfq_id);
CREATE INDEX quote_buyer ON quotations(buyer,rfq_id);
CREATE INDEX order_buyer ON purchase_orders(buyer,created_at DESC);
CREATE INDEX order_supplier ON purchase_orders(supplier,created_at DESC);
ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY parties ON invitations USING(active_org() IN (buyer,supplier));
ALTER TABLE rfqs ENABLE ROW LEVEL SECURITY;
CREATE POLICY view_rfq ON rfqs FOR SELECT USING(buyer=active_org() OR EXISTS(SELECT 1 FROM invitations i WHERE i.rfq_id=rfqs.id AND i.supplier=active_org()));
CREATE POLICY create_rfq ON rfqs FOR INSERT WITH CHECK(buyer=active_org());
CREATE POLICY change_rfq ON rfqs FOR UPDATE USING(buyer=active_org()) WITH CHECK(buyer=active_org());
ALTER TABLE quotations ENABLE ROW LEVEL SECURITY;
CREATE POLICY view_quote ON quotations FOR SELECT USING(active_org() IN (buyer,supplier));
CREATE POLICY offer ON quotations FOR INSERT WITH CHECK(supplier=active_org() AND EXISTS(SELECT 1 FROM invitations i WHERE i.rfq_id=quotations.rfq_id AND i.supplier=active_org() AND i.buyer=quotations.buyer));
ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY order_parties ON purchase_orders USING(active_org() IN (buyer,supplier));
ALTER TABLE order_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY order_history ON order_events USING(EXISTS(SELECT 1 FROM purchase_orders o WHERE o.id=order_id)) WITH CHECK(actor=actor_id() AND EXISTS(SELECT 1 FROM purchase_orders o WHERE o.id=order_id));
-- This narrowly scoped function can match private inventory without disclosing it to the buyer.
CREATE FUNCTION invite_suppliers(target uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  INSERT INTO public.invitations(rfq_id,buyer,supplier)
  SELECT r.id,r.buyer,l.supplier FROM public.rfqs r JOIN public.listings l ON l.part_id=r.part_id
  JOIN public.organizations s ON s.id=l.supplier
  WHERE r.id=target AND r.buyer=public.active_org() AND EXISTS(SELECT 1 FROM public.organization_memberships m WHERE m.org_id=r.buyer AND m.user_id=public.actor_id())
  AND r.status='open' AND s.verified AND s.kind='supplier' AND lower(s.region)=lower(r.region)
  AND l.stock>=r.quantity AND l.updated_at>=now()-interval '7 days' AND l.supplier<>r.buyer ON CONFLICT DO NOTHING
$$;
REVOKE ALL ON FUNCTION invite_suppliers(uuid) FROM PUBLIC;

 GRANT SELECT,INSERT,UPDATE ON rfqs,purchase_orders TO partsai_runtime;
 GRANT SELECT,INSERT ON quotations,order_events TO partsai_runtime;
 GRANT SELECT ON invitations TO partsai_runtime;
 GRANT EXECUTE ON FUNCTION invite_suppliers(uuid) TO partsai_runtime;
 ALTER TABLE rfqs ADD COLUMN quote_deadline date;
ALTER TABLE quotations ADD COLUMN discount_bps integer NOT NULL DEFAULT 0 CHECK(discount_bps BETWEEN 0 AND 10000);
CREATE FUNCTION note_quoted() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN UPDATE public.rfqs SET status='quoted' WHERE id=NEW.rfq_id AND status='open'; RETURN NEW; END $$;
CREATE TRIGGER quotation_received AFTER INSERT ON quotations FOR EACH ROW EXECUTE FUNCTION note_quoted();
