-- Row-Level Security for multi-tenant isolation.
--
-- Runtime connections use a NON-owner role (ayorshiftz_app). RLS policies apply
-- to that role because the table owner (migration user) is not forced through RLS.
-- Every request sets transaction-local settings via set_config(..., true):
--   app.current_org   tenant (organisation) id
--   app.current_user  authenticated user id
--   app.system        'on' only for trusted background jobs / platform-admin code paths

CREATE OR REPLACE FUNCTION app_current_org() RETURNS uuid
  LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('app.current_org', true), '')::uuid $$;

CREATE OR REPLACE FUNCTION app_current_user() RETURNS uuid
  LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('app.current_user', true), '')::uuid $$;

CREATE OR REPLACE FUNCTION app_is_system() RETURNS boolean
  LANGUAGE sql STABLE AS $$ SELECT coalesce(current_setting('app.system', true), 'off') = 'on' $$;

ALTER TABLE organisations ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON organisations
  USING (id = app_current_org() OR app_is_system())
  WITH CHECK (id = app_current_org() OR app_is_system());

-- A user may see their own memberships across organisations (for org switching);
-- everything else is limited to the active tenant.
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON memberships
  USING (organisation_id = app_current_org() OR user_id = app_current_user() OR app_is_system())
  WITH CHECK (organisation_id = app_current_org() OR app_is_system());

ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON invitations
  USING (organisation_id = app_current_org() OR app_is_system())
  WITH CHECK (organisation_id = app_current_org() OR app_is_system());

ALTER TABLE employees ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON employees
  USING (organisation_id = app_current_org() OR app_is_system())
  WITH CHECK (organisation_id = app_current_org() OR app_is_system());

ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON clients
  USING (organisation_id = app_current_org() OR app_is_system())
  WITH CHECK (organisation_id = app_current_org() OR app_is_system());

ALTER TABLE sites ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON sites
  USING (organisation_id = app_current_org() OR app_is_system())
  WITH CHECK (organisation_id = app_current_org() OR app_is_system());

ALTER TABLE employee_sites ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON employee_sites
  USING (organisation_id = app_current_org() OR app_is_system())
  WITH CHECK (organisation_id = app_current_org() OR app_is_system());

ALTER TABLE shifts ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON shifts
  USING (organisation_id = app_current_org() OR app_is_system())
  WITH CHECK (organisation_id = app_current_org() OR app_is_system());

ALTER TABLE shift_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON shift_assignments
  USING (organisation_id = app_current_org() OR app_is_system())
  WITH CHECK (organisation_id = app_current_org() OR app_is_system());

ALTER TABLE attendance_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON attendance_events
  USING (organisation_id = app_current_org() OR app_is_system())
  WITH CHECK (organisation_id = app_current_org() OR app_is_system());

ALTER TABLE email_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON email_messages
  USING (organisation_id = app_current_org() OR app_is_system())
  WITH CHECK (organisation_id = app_current_org() OR app_is_system());

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON audit_logs
  USING (organisation_id = app_current_org() OR app_is_system())
  WITH CHECK (organisation_id = app_current_org() OR app_is_system());

-- Public invitation lookup happens before a tenant is known (the join link
-- itself identifies the tenant). This narrow SECURITY DEFINER function returns
-- only the fields needed to render the join page; it cannot list invitations.
CREATE OR REPLACE FUNCTION resolve_invitation(p_code text)
RETURNS TABLE (
  invitation_id    uuid,
  organisation_id  uuid,
  organisation_name text,
  roles            "Role"[],
  site_id          uuid,
  max_uses         integer,
  uses             integer,
  expires_at       timestamp(3),
  revoked_at       timestamp(3),
  onboarding_policy "OnboardingPolicy",
  organisation_status "OrgStatus",
  trial_ends_at    timestamp(3)
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT i.id, i.organisation_id, o.name, i.roles, i.site_id, i.max_uses, i.uses,
         i.expires_at, i.revoked_at, o.onboarding_policy, o.status, o.trial_ends_at
  FROM invitations i
  JOIN organisations o ON o.id = i.organisation_id
  WHERE i.code = p_code
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ayorshiftz_app') THEN
    GRANT USAGE ON SCHEMA public TO ayorshiftz_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ayorshiftz_app;
    GRANT EXECUTE ON FUNCTION resolve_invitation(text) TO ayorshiftz_app;
    GRANT EXECUTE ON FUNCTION app_current_org(), app_current_user(), app_is_system() TO ayorshiftz_app;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ayorshiftz_app;
  END IF;
END $$;
