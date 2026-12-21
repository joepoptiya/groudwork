-- Only the isolated local CRM login uses this initial organization projection.
-- The server sets these claims after validating the Clerk session.
CREATE FUNCTION public.gw_crm_join_organization() RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE organization_id text := nullif(current_setting('request.jwt.claim.org_id',true),'');
DECLARE clerk_id text := nullif(current_setting('request.jwt.claim.sub',true),'');
DECLARE account_id text;
DECLARE joined_at text := to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
BEGIN
  IF organization_id IS NULL OR clerk_id IS NULL
    OR current_setting('request.jwt.claim.gw_wid',true) IS DISTINCT FROM organization_id
    OR current_setting('request.jwt.claim.gw_wr',true) IS DISTINCT FROM 'member'
    OR current_setting('request.jwt.claim.gw_uv',true) IS DISTINCT FROM '1'
    OR current_setting('request.jwt.claim.gw_mv',true) IS DISTINCT FROM '1'
  THEN
    RETURN false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.workspaces WHERE id=organization_id AND clerk_org_id=organization_id) THEN
    RETURN false;
  END IF;
  INSERT INTO public.app_users (id,clerk_user_id,email,name,created_at,updated_at)
    VALUES (clerk_id,clerk_id,'clerk+' || clerk_id || '@accounts.groundwork.invalid','Clerk account',joined_at,joined_at)
    ON CONFLICT DO NOTHING;
  SELECT id INTO account_id FROM public.app_users WHERE clerk_user_id=clerk_id AND authz_version=1;
  IF account_id IS NULL THEN RETURN false; END IF;
  INSERT INTO public.workspace_members (id,workspace_id,user_id,role,created_at)
  VALUES (organization_id || ':' || clerk_id,organization_id,account_id,'member',joined_at)
  ON CONFLICT DO NOTHING;
  RETURN FOUND;
END
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_crm_join_organization() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_crm_join_organization() TO groundwork_crm_app;
