CREATE FUNCTION public.gw_crm_edit_property(project_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  SELECT public.gw_project_visible(project_id) AND (
    public.gw_workspace_manager() OR EXISTS (
      SELECT 1 FROM public.project_members pm
      WHERE pm.property_id = project_id AND pm.user_id = public.gw_actor_user_id()
      AND (pm.role IN ('owner','admin') OR pm.role='contributor' AND
        (pm.specialty='agent' OR public.gw_has_project_grant(pm.grants_json,'edit_property')))
    )
  )
$fn$;--> statement-breakpoint
CREATE FUNCTION public.gw_crm_change_property(project_id text, changes jsonb, changed_at text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE tenant_id text := public.gw_active_workspace_id();
DECLARE seller text;
BEGIN
  IF tenant_id IS NULL OR NOT public.gw_project_visible(project_id) THEN RETURN false; END IF;
  SELECT coalesce(jsonb_object_agg(change.key, change.value), '{}'::jsonb) INTO changes
  FROM public.properties p CROSS JOIN LATERAL jsonb_each(changes) change
  WHERE p.id=project_id AND p.user_id=tenant_id
    AND to_jsonb(p)->change.key IS DISTINCT FROM change.value;
  seller := changes->>'seller_id';
  IF changes ? 'stage' AND NOT public.gw_project_action(project_id,'stage')
    OR changes ?| ARRAY['offer_price','arv'] AND NOT public.gw_crm_edit_finance(project_id, 'edit_analysis')
    OR changes ? 'rehab_cost' AND NOT public.gw_crm_edit_finance(project_id, 'edit_costing')
    OR changes ?| ARRAY['address','city','state','zip','property_type','seller_id','notes','asking_price']
       AND NOT public.gw_crm_edit_property(project_id)
    OR seller IS NOT NULL AND NOT (public.gw_contact_in_workspace(seller) AND public.gw_contact_visible(seller))
  THEN
    RAISE EXCEPTION 'Project editing access required' USING ERRCODE='42501';
  END IF;
  UPDATE public.properties p SET
    address=CASE WHEN changes ? 'address' THEN changes->>'address' ELSE p.address END,
    city=CASE WHEN changes ? 'city' THEN changes->>'city' ELSE p.city END,
    state=CASE WHEN changes ? 'state' THEN changes->>'state' ELSE p.state END,
    zip=CASE WHEN changes ? 'zip' THEN changes->>'zip' ELSE p.zip END,
    property_type=CASE WHEN changes ? 'property_type' THEN changes->>'property_type' ELSE p.property_type END,
    stage=CASE WHEN changes ? 'stage' THEN changes->>'stage' ELSE p.stage END,
    asking_price=CASE WHEN changes ? 'asking_price' THEN (changes->>'asking_price')::bigint ELSE p.asking_price END,
    offer_price=CASE WHEN changes ? 'offer_price' THEN (changes->>'offer_price')::bigint ELSE p.offer_price END,
    arv=CASE WHEN changes ? 'arv' THEN (changes->>'arv')::bigint ELSE p.arv END,
    rehab_cost=CASE WHEN changes ? 'rehab_cost' THEN (changes->>'rehab_cost')::bigint ELSE p.rehab_cost END,
    seller_id=CASE WHEN changes ? 'seller_id' THEN seller ELSE p.seller_id END,
    notes=CASE WHEN changes ? 'notes' THEN changes->>'notes' ELSE p.notes END,
    updated_at=changed_at WHERE p.id=project_id AND p.user_id=tenant_id;
  IF NOT FOUND THEN RETURN false; END IF;
  IF seller IS NOT NULL THEN
    INSERT INTO public.project_contacts VALUES (project_id,seller) ON CONFLICT DO NOTHING;
  END IF;
  RETURN true;
END
$fn$;--> statement-breakpoint
CREATE FUNCTION public.gw_crm_delete_property(project_id text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE tenant_id text := public.gw_active_workspace_id();
BEGIN
  IF NOT public.gw_workspace_manager() THEN
    RAISE EXCEPTION 'Workspace admin access required' USING ERRCODE='42501';
  END IF;
  PERFORM 1 FROM public.properties WHERE id=project_id AND user_id=tenant_id FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  DELETE FROM public.property_enrichment WHERE property_id=project_id AND user_id=tenant_id;
  DELETE FROM public.project_analysis WHERE property_id=project_id;
  DELETE FROM public.project_cost_items WHERE property_id=project_id;
  DELETE FROM public.tasks WHERE property_id=project_id AND user_id=tenant_id;
  DELETE FROM public.project_contacts WHERE property_id=project_id;
  DELETE FROM public.project_members WHERE property_id=project_id;
  DELETE FROM public.properties WHERE id=project_id AND user_id=tenant_id;
  RETURN FOUND;
END
$fn$;--> statement-breakpoint
CREATE FUNCTION public.gw_crm_save_contact(record_id text, input jsonb, linked_project text, changed_at text, editing boolean)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE tenant_id text := public.gw_active_workspace_id();
BEGIN
  IF tenant_id IS NULL THEN RETURN false; END IF;
  IF NOT public.gw_workspace_manager() THEN
    IF editing AND NOT EXISTS (
      SELECT 1 FROM public.project_contacts pc JOIN public.project_members pm ON pc.property_id=pm.property_id
      WHERE pc.contact_id=record_id AND pm.user_id=public.gw_actor_user_id()
        AND pm.role IN ('owner','admin','contributor') AND public.gw_project_visible(pc.property_id)
    ) OR NOT editing AND NOT coalesce(public.gw_project_visible(linked_project) AND EXISTS (
      SELECT 1 FROM public.project_members pm WHERE pm.property_id=linked_project
        AND pm.user_id=public.gw_actor_user_id() AND pm.role IN ('owner','admin','contributor')
    ),false) THEN
      RAISE EXCEPTION 'Project contact editing access required' USING ERRCODE='42501';
    END IF;
  END IF;
  IF editing THEN
    UPDATE public.contacts c SET name=CASE WHEN input ? 'name' THEN input->>'name' ELSE c.name END,
      role=CASE WHEN input ? 'role' THEN input->>'role' ELSE c.role END,
      phone=CASE WHEN input ? 'phone' THEN input->>'phone' ELSE c.phone END,
      email=CASE WHEN input ? 'email' THEN input->>'email' ELSE c.email END,
      company=CASE WHEN input ? 'company' THEN input->>'company' ELSE c.company END,
      notes=CASE WHEN input ? 'notes' THEN input->>'notes' ELSE c.notes END,
      updated_at=changed_at WHERE c.id=record_id AND c.user_id=tenant_id;
    RETURN FOUND;
  END IF;
  IF linked_project IS NOT NULL AND NOT public.gw_project_visible(linked_project) THEN
    RAISE EXCEPTION 'Project contact editing access required' USING ERRCODE='42501';
  END IF;
  INSERT INTO public.contacts (id,user_id,name,role,phone,email,company,notes,created_at,updated_at)
  VALUES (record_id,tenant_id,input->>'name',coalesce(input->>'role','Seller'),input->>'phone',
    input->>'email',input->>'company',input->>'notes',changed_at,changed_at);
  IF linked_project IS NOT NULL THEN INSERT INTO public.project_contacts VALUES (linked_project,record_id); END IF;
  RETURN true;
END
$fn$;--> statement-breakpoint
CREATE FUNCTION public.gw_crm_delete_contact(record_id text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE tenant_id text := public.gw_active_workspace_id();
BEGIN
  IF NOT public.gw_workspace_manager() THEN
    RAISE EXCEPTION 'Workspace admin access required' USING ERRCODE='42501';
  END IF;
  PERFORM 1 FROM public.contacts WHERE id=record_id AND user_id=tenant_id FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  DELETE FROM public.project_contacts WHERE contact_id=record_id;
  UPDATE public.tasks SET contact_id=NULL WHERE contact_id=record_id AND user_id=tenant_id;
  UPDATE public.properties SET seller_id=NULL WHERE seller_id=record_id AND user_id=tenant_id;
  DELETE FROM public.contacts WHERE id=record_id AND user_id=tenant_id;
  RETURN FOUND;
END
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_crm_edit_property(text), public.gw_crm_change_property(text,jsonb,text),
  public.gw_crm_delete_property(text), public.gw_crm_save_contact(text,jsonb,text,text,boolean),
  public.gw_crm_delete_contact(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_crm_change_property(text,jsonb,text), public.gw_crm_delete_property(text),
  public.gw_crm_save_contact(text,jsonb,text,text,boolean), public.gw_crm_delete_contact(text) TO groundwork_crm_app;
