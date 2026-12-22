CREATE FUNCTION public.gw_crm_create_property(record_id text, membership_id text, input jsonb, created text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE
  tenant_id text := public.gw_active_workspace_id();
  actor_id text := public.gw_actor_user_id();
  seller text := input->>'seller_id';
BEGIN
  IF tenant_id IS NULL OR actor_id IS NULL OR NOT (
    public.gw_workspace_manager() OR EXISTS (
      SELECT 1 FROM public.workspace_members m
      WHERE m.workspace_id = tenant_id AND m.user_id = actor_id
        AND m.status = 'active' AND m.can_create_projects = 1
    )
  ) THEN
    RAISE EXCEPTION 'Project creation access required' USING ERRCODE = '42501';
  END IF;
  IF seller IS NOT NULL AND NOT (
    public.gw_contact_in_workspace(seller) AND public.gw_contact_visible(seller)
  ) THEN
    RAISE EXCEPTION 'Project seller access required' USING ERRCODE = '42501';
  END IF;
  IF coalesce(input->>'address', '') = '' OR coalesce(input->>'city', '') = ''
     OR coalesce(input->>'state', '') !~ '^[A-Z]{2}$'
     OR coalesce(input->>'zip', '') !~ '^[0-9]{5}(-[0-9]{4})?$'
     OR coalesce(input->>'stage', '') NOT IN (
       'New lead', 'Contacted', 'Analyzing', 'Offer made', 'Under contract', 'Closed', 'Lost'
     )
  THEN
    RAISE EXCEPTION 'Invalid project fields' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.properties (id, user_id, address, city, state, zip, property_type, stage,
    asking_price, offer_price, arv, rehab_cost, seller_id, notes, created_at, updated_at)
  VALUES (record_id, tenant_id, input->>'address', input->>'city', input->>'state', input->>'zip',
    coalesce(input->>'property_type', 'Single family'), input->>'stage',
    (input->>'asking_price')::bigint, (input->>'offer_price')::bigint, (input->>'arv')::bigint,
    (input->>'rehab_cost')::bigint, seller, input->>'notes', created, created);
  INSERT INTO public.project_members (id, property_id, user_id, role, created_at)
  VALUES (membership_id, record_id, actor_id, 'owner', created);
  IF seller IS NOT NULL THEN
    INSERT INTO public.project_contacts (property_id, contact_id) VALUES (record_id, seller);
  END IF;
  INSERT INTO public.audit_events (id, workspace_id, actor_user_id, actor_clerk_id, action, subject_type, subject_id, created_at)
  VALUES (membership_id, tenant_id, actor_id, current_setting('request.jwt.claim.sub', true),
    'project.created', 'project', record_id, created);
  RETURN record_id;
END
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_crm_create_property(text, text, jsonb, text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_crm_create_property(text, text, jsonb, text) TO groundwork_crm_app;
