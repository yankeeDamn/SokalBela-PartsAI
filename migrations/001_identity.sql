
CREATE TABLE users (id text PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE, "emailVerified" boolean NOT NULL DEFAULT false, image text, "createdAt" timestamptz NOT NULL DEFAULT now(), "updatedAt" timestamptz NOT NULL DEFAULT now(), suspended boolean NOT NULL DEFAULT false);
CREATE TABLE user_sessions (id text PRIMARY KEY, token text NOT NULL UNIQUE, "userId" text NOT NULL REFERENCES users ON DELETE CASCADE, "expiresAt" timestamptz NOT NULL, "ipAddress" text, "userAgent" text, "createdAt" timestamptz NOT NULL DEFAULT now(), "updatedAt" timestamptz NOT NULL DEFAULT now());
CREATE INDEX session_user_idx ON user_sessions("userId");
CREATE TABLE accounts (id text PRIMARY KEY, "accountId" text NOT NULL, "providerId" text NOT NULL, "userId" text NOT NULL REFERENCES users ON DELETE CASCADE, password text, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz, scope text, "createdAt" timestamptz NOT NULL DEFAULT now(), "updatedAt" timestamptz NOT NULL DEFAULT now(), UNIQUE("providerId","accountId"));
CREATE TABLE verifications (id text PRIMARY KEY, identifier text NOT NULL, value text NOT NULL, "expiresAt" timestamptz NOT NULL, "createdAt" timestamptz DEFAULT now(), "updatedAt" timestamptz DEFAULT now());
CREATE TABLE rate_limits(id text PRIMARY KEY, key text NOT NULL UNIQUE, count integer NOT NULL, "lastRequest" bigint NOT NULL);
CREATE TABLE platform_roles(user_id text NOT NULL REFERENCES users, role text NOT NULL CHECK(role IN ('admin','catalogue','verifier','support','analyst')), PRIMARY KEY(user_id,role));
CREATE TABLE organizations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, kind text NOT NULL CHECK(kind IN ('workshop','fleet','supplier')), region text NOT NULL, created_by text NOT NULL REFERENCES users, verified boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE organization_memberships(user_id text REFERENCES users,org_id uuid REFERENCES organizations,role text NOT NULL CHECK(role IN ('owner','advisor','fleet_manager','procurement','staff','sales','inventory','mechanic','readonly','org_admin','annotator','manufacturer_rep')),PRIMARY KEY(user_id,org_id));
CREATE INDEX membership_org ON organization_memberships(org_id);
CREATE TABLE audit_logs(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,actor text NOT NULL REFERENCES users,org_id uuid REFERENCES organizations,action text NOT NULL,subject text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE FUNCTION actor_id() RETURNS text LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('parts.actor',true),'') $$;
CREATE FUNCTION active_org() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('parts.org',true),'')::uuid $$;
CREATE FUNCTION platform_access(wanted text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS (SELECT 1 FROM platform_roles WHERE user_id=actor_id() AND role IN ('admin',wanted)) $$;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY log_event ON audit_logs FOR INSERT WITH CHECK(actor=actor_id() AND org_id IS NOT DISTINCT FROM active_org());
CREATE POLICY read_audit ON audit_logs FOR SELECT USING(platform_access('admin'));
-- The site uses a separate unprivileged login. Never deploy the migration credential.
CREATE ROLE partsai_runtime NOLOGIN;
GRANT USAGE ON SCHEMA public TO partsai_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON users,user_sessions,accounts,verifications,rate_limits TO partsai_runtime;
GRANT SELECT ON platform_roles TO partsai_runtime;

GRANT SELECT,INSERT ON organization_memberships,audit_logs TO partsai_runtime;
GRANT SELECT,INSERT,UPDATE ON organizations TO partsai_runtime;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO partsai_runtime;
CREATE TABLE organization_invitations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org_id uuid NOT NULL REFERENCES organizations, recipient text NOT NULL REFERENCES users, role text NOT NULL, inviter text NOT NULL REFERENCES users,expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days', accepted_at timestamptz);
ALTER TABLE organization_invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY pending_member ON organization_invitations USING(org_id=active_org() OR recipient=actor_id()) WITH CHECK(org_id=active_org() OR recipient=actor_id());
GRANT SELECT,INSERT,UPDATE ON organization_invitations TO partsai_runtime;
CREATE TABLE request_buckets(key text PRIMARY KEY,window_start timestamptz NOT NULL,hits integer NOT NULL);
GRANT SELECT,INSERT,UPDATE,DELETE ON request_buckets TO partsai_runtime;
CREATE INDEX rate_window ON request_buckets(window_start);
