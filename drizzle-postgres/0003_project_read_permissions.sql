-- A row policy does not hide columns. Grant only the columns the staging read needs.
REVOKE SELECT ON public.app_users, public.properties, public.user_integrations,
  public.realie_integrations FROM groundwork_app;--> statement-breakpoint
GRANT SELECT (id, clerk_user_id, email, name, is_system_admin, authz_version,
  created_at, updated_at) ON public.app_users TO groundwork_app;--> statement-breakpoint
GRANT SELECT (id, user_id, address, city, state, zip, property_type, stage,
  created_at, updated_at) ON public.properties TO groundwork_app;--> statement-breakpoint

CREATE FUNCTION public.gw_has_project_grant(grants text, permission text) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path = pg_catalog AS $fn$
DECLARE parsed jsonb;
BEGIN
  parsed := grants::jsonb;
  RETURN jsonb_typeof(parsed) = 'array' AND parsed ? permission;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN false;
END
$fn$;--> statement-breakpoint
CREATE FUNCTION public.gw_contact_in_workspace(contact_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  SELECT EXISTS (
    SELECT 1 FROM public.contacts c WHERE c.id = contact_id
      AND c.user_id = public.gw_active_workspace_id()
  )
$fn$;--> statement-breakpoint
CREATE FUNCTION public.gw_project_action(project_id text, action text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  SELECT public.gw_project_visible(project_id) AND (
    public.gw_workspace_manager() OR EXISTS (
      SELECT 1 FROM public.project_members AS pm
      WHERE pm.property_id = project_id AND pm.user_id = public.gw_actor_user_id()
        AND (
          action = 'view'
          OR pm.role IN ('owner', 'admin')
          OR (action IN ('view_tasks', 'view_contacts', 'view_team')
              AND (pm.role = 'contributor' OR public.gw_has_project_grant(pm.grants_json, action)))
          OR (action = 'view_analysis'
              AND ((pm.role = 'contributor' AND pm.specialty IN ('analyst', 'financing'))
                   OR public.gw_has_project_grant(pm.grants_json, 'view_analysis')
                   OR (pm.role = 'contributor' AND public.gw_has_project_grant(pm.grants_json, 'edit_analysis'))))
          OR (action = 'view_costing'
              AND ((pm.role = 'contributor' AND pm.specialty IN ('contractor', 'analyst', 'financing'))
                   OR public.gw_has_project_grant(pm.grants_json, 'view_costing')
                   OR (pm.role = 'contributor' AND public.gw_has_project_grant(pm.grants_json, 'edit_costing'))))
        )
    )
  )
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_has_project_grant(text, text) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_project_action(text, text) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_contact_in_workspace(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_has_project_grant(text, text),
  public.gw_project_action(text, text), public.gw_contact_in_workspace(text) TO groundwork_app;--> statement-breakpoint

CREATE FUNCTION public.gw_contact_visible(contact_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  SELECT public.gw_workspace_manager() OR EXISTS (
    SELECT 1 FROM public.project_contacts pc
    WHERE pc.contact_id = contact_id AND public.gw_project_action(pc.property_id, 'view_contacts')
  ) OR EXISTS (
    SELECT 1 FROM public.properties p
    WHERE p.seller_id = contact_id AND public.gw_project_action(p.id, 'view_contacts')
  )
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_contact_visible(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_contact_visible(text) TO groundwork_app;--> statement-breakpoint
DROP POLICY gw_contacts_read ON public.contacts;--> statement-breakpoint
CREATE POLICY gw_contacts_read ON public.contacts FOR SELECT TO groundwork_app
  USING (user_id = public.gw_active_workspace_id() AND public.gw_contact_visible(id));--> statement-breakpoint
DROP POLICY gw_tasks_read ON public.tasks;--> statement-breakpoint
CREATE POLICY gw_tasks_read ON public.tasks FOR SELECT TO groundwork_app
  USING (user_id = public.gw_active_workspace_id() AND (
    public.gw_workspace_manager() OR
    (property_id IS NOT NULL AND public.gw_project_action(property_id, 'view_tasks'))
  ));--> statement-breakpoint
DROP POLICY gw_project_members_read ON public.project_members;--> statement-breakpoint
CREATE POLICY gw_project_members_read ON public.project_members FOR SELECT TO groundwork_app
  USING (public.gw_project_action(property_id, 'view_team'));--> statement-breakpoint
DROP POLICY gw_project_contacts_read ON public.project_contacts;--> statement-breakpoint
CREATE POLICY gw_project_contacts_read ON public.project_contacts FOR SELECT TO groundwork_app
  USING (public.gw_project_action(property_id, 'view_contacts')
    AND public.gw_contact_in_workspace(contact_id));--> statement-breakpoint
DROP POLICY gw_project_analysis_read ON public.project_analysis;--> statement-breakpoint
CREATE POLICY gw_project_analysis_read ON public.project_analysis FOR SELECT TO groundwork_app
  USING (public.gw_project_action(property_id, 'view_analysis'));--> statement-breakpoint
DROP POLICY gw_project_cost_items_read ON public.project_cost_items;--> statement-breakpoint
CREATE POLICY gw_project_cost_items_read ON public.project_cost_items FOR SELECT TO groundwork_app
  USING (public.gw_project_action(property_id, 'view_costing'));
