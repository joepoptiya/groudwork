CREATE FUNCTION public.gw_crm_restore_reinvited_member(clerk_joined_at bigint, event_id text, changed_at text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE account_id text := public.gw_actor_user_id();
DECLARE tenant_id text;
DECLARE removed_at timestamptz;
BEGIN
  IF account_id IS NULL OR clerk_joined_at IS NULL OR clerk_joined_at <= 0 THEN RETURN false; END IF;
  SELECT m.workspace_id INTO tenant_id
  FROM public.workspace_members m JOIN public.workspaces w ON w.id=m.workspace_id
  WHERE m.user_id=account_id AND m.status='removed'
    AND w.clerk_org_id=nullif(current_setting('request.jwt.claim.org_id',true),'')
  FOR UPDATE OF m;
  IF NOT FOUND THEN RETURN false; END IF;
  SELECT max(a.created_at::timestamptz) INTO removed_at
  FROM public.audit_events a WHERE a.workspace_id=tenant_id AND a.subject_id=account_id
    AND a.action='workspace.member_removed';
  IF removed_at IS NULL OR to_timestamp(clerk_joined_at::double precision / 1000) <= removed_at THEN RETURN false; END IF;
  UPDATE public.workspace_members SET status='active', role='member', can_create_projects=0, authz_version=authz_version+1
    WHERE workspace_id=tenant_id AND user_id=account_id AND status='removed';
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.audit_events(id,workspace_id,actor_user_id,action,subject_type,subject_id,created_at)
    VALUES(event_id,tenant_id,account_id,'workspace.member_rejoined','user',account_id,changed_at);
  RETURN true;
END
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_crm_restore_reinvited_member(bigint,text,text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_crm_restore_reinvited_member(bigint,text,text) TO groundwork_crm_app;
