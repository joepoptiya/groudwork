-- Provision only the first owner of a new Clerk organization. This function
-- runs after the Site verifies Clerk's JWT and sets transaction-local claims.
-- Existing workspaces never grant a new membership through this path.
CREATE OR REPLACE FUNCTION public.gw_bootstrap_clerk_workspace(workspace_name text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE
  actor_id text := nullif(current_setting('request.jwt.claim.sub', true), '');
  organization_id text := nullif(current_setting('request.jwt.claim.org_id', true), '');
  account_id text;
  inserted_id text;
  created_at_text text := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
BEGIN
  IF actor_id IS NULL OR organization_id IS NULL
    OR current_setting('request.jwt.claim.gw_wid', true) IS DISTINCT FROM organization_id
    OR current_setting('request.jwt.claim.gw_wr', true) IS DISTINCT FROM 'owner'
    OR current_setting('request.jwt.claim.gw_uv', true) IS DISTINCT FROM '1'
    OR current_setting('request.jwt.claim.gw_mv', true) IS DISTINCT FROM '1'
  THEN
    RETURN false;
  END IF;

  -- A Clerk organization may be initialized once. A removed member cannot
  -- regain access by presenting an old or otherwise valid Clerk token.
  IF EXISTS (SELECT 1 FROM public.workspaces WHERE id = organization_id OR clerk_org_id = organization_id) THEN
    RETURN false;
  END IF;

  INSERT INTO public.workspaces (id, name, clerk_org_id, created_at)
  VALUES (organization_id, left(coalesce(nullif(btrim(workspace_name), ''), 'New workspace'), 120),
          organization_id, created_at_text)
  ON CONFLICT DO NOTHING RETURNING id INTO inserted_id;
  IF inserted_id IS NULL THEN RETURN false; END IF;

  INSERT INTO public.app_users (id, clerk_user_id, email, name, password_hash,
    email_verified, is_system_admin, authz_version, must_change_password, created_at, updated_at)
  VALUES (actor_id, actor_id, 'clerk+' || actor_id || '@accounts.groundwork.invalid',
    'Clerk account', NULL, 0, 0, 1, 0, created_at_text, created_at_text)
  ON CONFLICT DO NOTHING;
  SELECT id INTO account_id FROM public.app_users WHERE clerk_user_id = actor_id;
  IF account_id IS NULL THEN RAISE EXCEPTION 'Clerk account could not be provisioned'; END IF;

  INSERT INTO public.workspace_members (id, workspace_id, user_id, role,
    authz_version, can_create_projects, status, created_at)
  VALUES (organization_id || ':' || actor_id, organization_id, account_id, 'owner',
    1, 1, 'active', created_at_text);
  RETURN true;
END
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_bootstrap_clerk_workspace(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_bootstrap_clerk_workspace(text) TO groundwork_app;
