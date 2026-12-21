-- Existing RentCast and Realie records retain legacy column names. Current
-- writes require that the stored ID resolve to the signed-in workspace.
GRANT INSERT, DELETE ON public.user_integrations, public.realie_integrations TO groundwork_crm_app;--> statement-breakpoint
GRANT UPDATE (rentcast_ciphertext, rentcast_iv, rentcast_last_four, comp_count, search_radius, updated_at)
  ON public.user_integrations TO groundwork_crm_app;--> statement-breakpoint
GRANT UPDATE (ciphertext, iv, last_four, updated_at)
  ON public.realie_integrations TO groundwork_crm_app;--> statement-breakpoint
GRANT SELECT (user_id, rentcast_last_four, comp_count, search_radius, updated_at)
  ON public.user_integrations TO groundwork_crm_app;--> statement-breakpoint
GRANT SELECT (user_id, last_four, updated_at) ON public.realie_integrations TO groundwork_crm_app;--> statement-breakpoint

CREATE POLICY gw_rentcast_create ON public.user_integrations FOR INSERT TO groundwork_crm_app
  WITH CHECK (public.gw_workspace_manager() AND user_id = public.gw_active_workspace_id());--> statement-breakpoint
CREATE POLICY gw_rentcast_update ON public.user_integrations FOR UPDATE TO groundwork_crm_app
  USING (public.gw_workspace_manager() AND user_id = public.gw_active_workspace_id())
  WITH CHECK (public.gw_workspace_manager() AND user_id = public.gw_active_workspace_id());--> statement-breakpoint
CREATE POLICY gw_rentcast_delete ON public.user_integrations FOR DELETE TO groundwork_crm_app
  USING (public.gw_workspace_manager() AND user_id = public.gw_active_workspace_id());--> statement-breakpoint

CREATE POLICY gw_realie_create ON public.realie_integrations FOR INSERT TO groundwork_crm_app
  WITH CHECK (public.gw_workspace_manager() AND user_id = public.gw_active_workspace_id());--> statement-breakpoint
CREATE POLICY gw_realie_update ON public.realie_integrations FOR UPDATE TO groundwork_crm_app
  USING (public.gw_workspace_manager() AND user_id = public.gw_active_workspace_id())
  WITH CHECK (public.gw_workspace_manager() AND user_id = public.gw_active_workspace_id());--> statement-breakpoint
CREATE POLICY gw_realie_delete ON public.realie_integrations FOR DELETE TO groundwork_crm_app
  USING (public.gw_workspace_manager() AND user_id = public.gw_active_workspace_id());
