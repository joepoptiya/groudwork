CREATE FUNCTION public.gw_crm_role_projection()
RETURNS TABLE (organization_id text, workspace_id text, clerk_user_id text, role text, member_version integer,
  user_version integer, is_admin boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  SELECT w.clerk_org_id,w.id,u.clerk_user_id,m.role,m.authz_version,u.authz_version,u.is_system_admin=1
  FROM public.app_users u
  JOIN public.workspace_members m ON m.user_id=u.id AND m.status='active'
  JOIN public.workspaces w ON w.id=m.workspace_id
  WHERE u.clerk_user_id=nullif(current_setting('request.jwt.claim.sub',true),'')
    AND w.clerk_org_id=nullif(current_setting('request.jwt.claim.org_id',true),'')
$fn$;--> statement-breakpoint
CREATE FUNCTION public.gw_crm_change_workspace_role(target_user text, assignment text, can_create boolean,
  event_id text, changed_at text)
RETURNS TABLE (organization_id text, workspace_id text, clerk_user_id text, role text, member_version integer,
  user_version integer, is_admin boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE tenant_id text := public.gw_active_workspace_id();
DECLARE actor_id text := public.gw_actor_user_id();
DECLARE target_role text;
DECLARE previous_owner text;
BEGIN
  IF tenant_id IS NULL OR current_setting('request.jwt.claim.gw_wr',true) IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'Workspace owner access required' USING ERRCODE='42501';
  END IF;
  IF assignment NOT IN ('owner','admin','member') THEN
    RAISE EXCEPTION 'Invalid workspace role' USING ERRCODE='22023';
  END IF;
  PERFORM 1 FROM public.workspaces w WHERE w.id=tenant_id FOR UPDATE;
  SELECT m.role INTO target_role FROM public.workspace_members m
    JOIN public.app_users u ON u.id=m.user_id
    WHERE m.workspace_id=tenant_id AND m.user_id=target_user AND m.status='active'
      AND u.clerk_user_id IS NOT NULL
    FOR UPDATE OF m;
  IF NOT FOUND THEN RETURN; END IF;
  IF target_role='owner' AND assignment<>'owner' THEN
    RAISE EXCEPTION 'Transfer workspace ownership first' USING ERRCODE='23514';
  END IF;
  IF assignment='owner' AND target_role<>'owner' THEN
    UPDATE public.workspace_members m SET role='admin',authz_version=m.authz_version+1
      WHERE m.workspace_id=tenant_id AND m.user_id=actor_id AND m.role='owner'
      RETURNING m.user_id INTO previous_owner;
  END IF;
  UPDATE public.workspace_members m SET authz_version=m.authz_version + CASE WHEN m.role<>assignment THEN 1 ELSE 0 END,
    role=assignment,can_create_projects=CASE WHEN assignment='owner' OR can_create THEN 1 ELSE 0 END
    WHERE m.workspace_id=tenant_id AND m.user_id=target_user;
  INSERT INTO public.audit_events (id,workspace_id,actor_user_id,action,subject_type,subject_id,summary,created_at)
    VALUES (event_id,tenant_id,actor_id,'workspace.role_changed','user',target_user,
      jsonb_build_object('role',assignment,'previous_role',target_role),changed_at);
  RETURN QUERY SELECT w.clerk_org_id,w.id,u.clerk_user_id,m.role,m.authz_version,u.authz_version,u.is_system_admin=1
    FROM public.workspace_members m JOIN public.app_users u ON u.id=m.user_id
    JOIN public.workspaces w ON w.id=m.workspace_id
    WHERE w.id=tenant_id AND (m.user_id=target_user OR m.user_id=previous_owner)
    ORDER BY CASE m.role WHEN 'owner' THEN 0 ELSE 1 END;
END
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_crm_role_projection(),
  public.gw_crm_change_workspace_role(text,text,boolean,text,text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_crm_role_projection(),
  public.gw_crm_change_workspace_role(text,text,boolean,text,text) TO groundwork_crm_app;
