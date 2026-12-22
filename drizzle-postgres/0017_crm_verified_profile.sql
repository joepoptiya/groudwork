CREATE FUNCTION public.gw_crm_save_verified_profile(profile_name text, verified_email text, changed_at text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE account_id text := public.gw_actor_user_id();
BEGIN
  IF account_id IS NULL OR public.gw_active_workspace_id() IS NULL
    OR verified_email IS NULL OR verified_email !~ '^[^[:space:]@]+@[^[:space:]@]+$'
    OR length(verified_email) > 254 THEN
    RETURN false;
  END IF;
  UPDATE public.app_users u SET email = lower(verified_email),
    name = left(coalesce(nullif(btrim(profile_name),''),split_part(verified_email,'@',1)),120),
    email_verified = 1, updated_at = changed_at
  WHERE u.id=account_id AND u.email LIKE '%@accounts.groundwork.invalid';
  RETURN FOUND;
END
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_crm_save_verified_profile(text,text,text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_crm_save_verified_profile(text,text,text) TO groundwork_crm_app;
