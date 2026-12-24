CREATE FUNCTION public.gw_crm_edit_finance(project_id text, action text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  SELECT action IN ('edit_analysis','edit_costing') AND public.gw_project_visible(project_id)
    AND (public.gw_workspace_manager() OR EXISTS (
      SELECT 1 FROM public.project_members pm
      WHERE pm.property_id = project_id AND pm.user_id = public.gw_actor_user_id()
        AND (pm.role IN ('owner','admin') OR (
          pm.role = 'contributor' AND (
            public.gw_has_project_grant(pm.grants_json, action)
            OR (action = 'edit_analysis' AND pm.specialty = 'analyst')
            OR (action = 'edit_costing' AND pm.specialty = 'contractor')
          )
        ))
    ))
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_crm_edit_finance(text, text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_crm_edit_finance(text, text) TO groundwork_crm_app;--> statement-breakpoint
GRANT INSERT ON public.project_analysis, public.project_cost_items TO groundwork_crm_app;--> statement-breakpoint
GRANT UPDATE (purchase_price, arv, closing_costs, holding_costs, selling_cost_percent, financing_costs, other_costs, updated_at)
  ON public.project_analysis TO groundwork_crm_app;--> statement-breakpoint
GRANT UPDATE (category, description, quantity, unit_cost, updated_at) ON public.project_cost_items TO groundwork_crm_app;--> statement-breakpoint
GRANT DELETE ON public.project_cost_items TO groundwork_crm_app;--> statement-breakpoint
CREATE POLICY gw_analysis_create ON public.project_analysis FOR INSERT TO groundwork_crm_app
  WITH CHECK (public.gw_crm_edit_finance(property_id,'edit_analysis'));--> statement-breakpoint
CREATE POLICY gw_analysis_update ON public.project_analysis FOR UPDATE TO groundwork_crm_app
  USING (public.gw_crm_edit_finance(property_id,'edit_analysis'))
  WITH CHECK (public.gw_crm_edit_finance(property_id,'edit_analysis'));--> statement-breakpoint
CREATE POLICY gw_cost_create ON public.project_cost_items FOR INSERT TO groundwork_crm_app
  WITH CHECK (public.gw_crm_edit_finance(property_id,'edit_costing'));--> statement-breakpoint
CREATE POLICY gw_cost_update ON public.project_cost_items FOR UPDATE TO groundwork_crm_app
  USING (public.gw_crm_edit_finance(property_id,'edit_costing'))
  WITH CHECK (public.gw_crm_edit_finance(property_id,'edit_costing'));--> statement-breakpoint
CREATE POLICY gw_cost_delete ON public.project_cost_items FOR DELETE TO groundwork_crm_app
  USING (public.gw_crm_edit_finance(property_id,'edit_costing'));
