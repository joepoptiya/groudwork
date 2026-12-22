CREATE FUNCTION public.gw_crm_workspace_team()
RETURNS TABLE (user_id text, name text, email text, role text, status text, can_create_projects integer, created_at text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  SELECT u.id,u.name,u.email,m.role,m.status,m.can_create_projects,m.created_at
  FROM public.workspace_members m JOIN public.app_users u ON u.id=m.user_id
  WHERE m.workspace_id=public.gw_active_workspace_id() AND public.gw_workspace_manager()
    AND m.status <> 'removed'
  ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,u.name
$fn$;--> statement-breakpoint
CREATE FUNCTION public.gw_crm_revoke_workspace_user(target_user text, event_id text, changed_at text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE tenant_id text := public.gw_active_workspace_id();
DECLARE actor_id text := public.gw_actor_user_id();
DECLARE target_role text;
BEGIN
  IF NOT public.gw_workspace_manager() OR target_user = actor_id THEN
    RAISE EXCEPTION 'Workspace admin access required' USING ERRCODE='42501';
  END IF;
  PERFORM 1 FROM public.workspaces WHERE id=tenant_id FOR UPDATE;
  SELECT m.role INTO target_role FROM public.workspace_members m
  WHERE m.workspace_id=tenant_id AND m.user_id=target_user AND m.status<>'removed' FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF target_role='owner' OR target_role='admin' AND current_setting('request.jwt.claim.gw_wr',true)<>'owner' THEN
    RAISE EXCEPTION 'Workspace owner access required' USING ERRCODE='42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.project_members pm JOIN public.properties p ON p.id=pm.property_id
    WHERE p.user_id=tenant_id AND pm.user_id=target_user AND pm.role='owner') THEN
    RAISE EXCEPTION 'Transfer project ownership first' USING ERRCODE='23514';
  END IF;
  DELETE FROM public.project_members pm USING public.properties p
  WHERE p.id=pm.property_id AND p.user_id=tenant_id AND pm.user_id=target_user;
  UPDATE public.workspace_members SET status='removed', authz_version=authz_version+1
    WHERE workspace_id=tenant_id AND user_id=target_user;
  INSERT INTO public.audit_events (id,workspace_id,actor_user_id,action,subject_type,subject_id,created_at)
    VALUES (event_id,tenant_id,actor_id,'workspace.member_removed','user',target_user,changed_at);
  RETURN true;
END
$fn$;--> statement-breakpoint
CREATE FUNCTION public.gw_crm_set_project_creation(target_user text, can_create boolean)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE tenant_id text := public.gw_active_workspace_id();
BEGIN
  IF NOT public.gw_workspace_manager() THEN
    RAISE EXCEPTION 'Workspace admin access required' USING ERRCODE='42501';
  END IF;
  UPDATE public.workspace_members SET can_create_projects=can_create::integer
  WHERE workspace_id=tenant_id AND user_id=target_user AND status='active' AND role<>'owner'
    AND (role='member' OR current_setting('request.jwt.claim.gw_wr',true)='owner');
  RETURN FOUND;
END
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_crm_workspace_team(), public.gw_crm_revoke_workspace_user(text,text,text),
  public.gw_crm_set_project_creation(text,boolean) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_crm_workspace_team(), public.gw_crm_revoke_workspace_user(text,text,text),
  public.gw_crm_set_project_creation(text,boolean) TO groundwork_crm_app;
