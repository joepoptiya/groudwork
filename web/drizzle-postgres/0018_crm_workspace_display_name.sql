CREATE FUNCTION public.gw_crm_sync_workspace_name(organization_name text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE tenant_id text := public.gw_active_workspace_id();
BEGIN
  IF tenant_id IS NULL OR NOT public.gw_workspace_manager() OR nullif(btrim(organization_name),'') IS NULL THEN
    RETURN false;
  END IF;
  UPDATE public.workspaces SET name=left(btrim(organization_name),120)
  WHERE id=tenant_id AND name='New workspace' AND name IS DISTINCT FROM left(btrim(organization_name),120);
  RETURN FOUND;
END
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_crm_sync_workspace_name(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_crm_sync_workspace_name(text) TO groundwork_crm_app;
