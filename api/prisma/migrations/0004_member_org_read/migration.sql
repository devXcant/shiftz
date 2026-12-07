-- Users can read the organisations they belong to (needed for organisation switching
-- and for the sign-in landing page). Other organisation rows stay hidden.
CREATE POLICY organisation_member_read ON organisations
  FOR SELECT
  USING (id IN (SELECT m.organisation_id FROM memberships m WHERE m.user_id = app_current_user()));
