GRANT SELECT (can_create_projects) ON public.workspace_members TO groundwork_crm_app;--> statement-breakpoint
CREATE FUNCTION public.gw_crm_workspace_properties()
RETURNS TABLE (
  id text, user_id text, address text, city text, state text, zip text, property_type text,
  stage text, asking_price bigint, offer_price bigint, arv bigint, rehab_cost bigint, seller_id text,
  notes text, created_at text, updated_at text, project_role text, project_specialty text, project_grants text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  SELECT p.id, p.user_id, p.address, p.city, p.state, p.zip, p.property_type, p.stage,
    p.asking_price,
    CASE WHEN public.gw_project_action(p.id, 'view_analysis') THEN p.offer_price END,
    CASE WHEN public.gw_project_action(p.id, 'view_analysis') THEN p.arv END,
    CASE WHEN public.gw_project_action(p.id, 'view_costing') THEN p.rehab_cost END,
    CASE WHEN public.gw_project_action(p.id, 'view_contacts') THEN p.seller_id END,
    p.notes, p.created_at, p.updated_at, pm.role, pm.specialty, pm.grants_json
  FROM public.properties p
  LEFT JOIN public.project_members pm ON pm.property_id = p.id AND pm.user_id = public.gw_actor_user_id()
  WHERE p.user_id = public.gw_active_workspace_id() AND public.gw_project_visible(p.id)
  ORDER BY p.updated_at DESC, p.id
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_crm_workspace_properties() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_crm_workspace_properties() TO groundwork_crm_app;
