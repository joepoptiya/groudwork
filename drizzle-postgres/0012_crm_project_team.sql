CREATE FUNCTION public.gw_crm_project_team(project_id text)
RETURNS TABLE (user_id text, name text, email text, role text, specialty text, grants_json text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  SELECT u.id,u.name,u.email,pm.role,pm.specialty,pm.grants_json
  FROM public.workspace_members m JOIN public.app_users u ON u.id=m.user_id
  LEFT JOIN public.project_members pm ON pm.property_id=project_id AND pm.user_id=u.id
  WHERE m.workspace_id=public.gw_active_workspace_id() AND m.status='active'
    AND public.gw_project_action(project_id,'view_team')
    AND (public.gw_project_action(project_id,'manage') OR pm.role IS NOT NULL)
  ORDER BY CASE pm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'contributor' THEN 2 WHEN 'viewer' THEN 3 ELSE 4 END,u.name
$fn$;--> statement-breakpoint
CREATE FUNCTION public.gw_crm_change_project_team(project_id text, member_id text, target_user text,
  assignment text, specialty text, grants text, changed_at text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE tenant_id text := public.gw_active_workspace_id();
DECLARE current_role text;
BEGIN
  PERFORM 1 FROM public.properties WHERE id=project_id AND user_id=tenant_id FOR UPDATE;
  IF NOT FOUND OR NOT public.gw_project_action(project_id,'manage') THEN
    RAISE EXCEPTION 'Project management access required' USING ERRCODE='42501';
  END IF;
  SELECT pm.role INTO current_role FROM public.project_members pm
    WHERE pm.property_id=project_id AND pm.user_id=target_user;
  IF assignment IS NULL THEN
    DELETE FROM public.project_members WHERE property_id=project_id AND user_id=target_user AND role<>'owner';
    RETURN FOUND;
  END IF;
  IF current_role='owner' AND assignment<>'owner' THEN RETURN false; END IF;
  IF assignment NOT IN ('owner','admin','contributor','viewer') OR NOT EXISTS (
    SELECT 1 FROM public.workspace_members wm WHERE wm.workspace_id=tenant_id
      AND wm.user_id=target_user AND wm.status='active'
  ) THEN
    RAISE EXCEPTION 'Choose an active workspace member and role' USING ERRCODE='22023';
  END IF;
  IF assignment='owner' AND current_role IS DISTINCT FROM 'owner' THEN
    IF NOT public.gw_workspace_manager() AND NOT EXISTS (
      SELECT 1 FROM public.project_members pm
      WHERE pm.property_id=project_id AND pm.user_id=public.gw_actor_user_id() AND pm.role='owner'
    ) THEN
      RAISE EXCEPTION 'Project owner access required' USING ERRCODE='42501';
    END IF;
    UPDATE public.project_members SET role='admin' WHERE property_id=project_id AND role='owner';
  END IF;
  INSERT INTO public.project_members (id,property_id,user_id,role,specialty,grants_json,created_at)
  VALUES (member_id,project_id,target_user,assignment,specialty,grants,changed_at)
  ON CONFLICT(property_id,user_id) DO UPDATE
    SET role=excluded.role,specialty=excluded.specialty,grants_json=excluded.grants_json;
  RETURN true;
END
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_crm_project_team(text),
  public.gw_crm_change_project_team(text,text,text,text,text,text,text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_crm_project_team(text),
  public.gw_crm_change_project_team(text,text,text,text,text,text,text) TO groundwork_crm_app;
