-- Mutation access is separate from the Epic 0 read role.
DO $role$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'groundwork_crm_app') THEN
    CREATE ROLE groundwork_crm_app NOLOGIN NOBYPASSRLS;
  END IF;
END $role$;--> statement-breakpoint
GRANT groundwork_app TO groundwork_crm_app;--> statement-breakpoint

CREATE FUNCTION public.gw_task_action(workspace_id text, project_id text, linked_contact_id text, remove_task boolean)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  SELECT workspace_id = public.gw_active_workspace_id()
    AND (linked_contact_id IS NULL OR (public.gw_contact_in_workspace(linked_contact_id)
      AND public.gw_contact_visible(linked_contact_id)))
    AND CASE WHEN project_id IS NULL THEN public.gw_workspace_manager()
      ELSE public.gw_project_visible(project_id) AND (
        public.gw_workspace_manager() OR EXISTS (
          SELECT 1 FROM public.project_members pm
          WHERE pm.property_id = project_id AND pm.user_id = public.gw_actor_user_id()
            AND (pm.role IN ('owner', 'admin') OR (NOT remove_task AND pm.role = 'contributor'))
        )
      )
    END
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_task_action(text, text, text, boolean) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_task_action(text, text, text, boolean) TO groundwork_crm_app;--> statement-breakpoint
GRANT INSERT ON public.tasks TO groundwork_crm_app;--> statement-breakpoint
GRANT UPDATE (title, due_date, status, property_id, contact_id, notes, updated_at) ON public.tasks TO groundwork_crm_app;--> statement-breakpoint
GRANT DELETE ON public.tasks TO groundwork_crm_app;--> statement-breakpoint
CREATE POLICY gw_tasks_create ON public.tasks FOR INSERT TO groundwork_crm_app
  WITH CHECK (public.gw_task_action(user_id, property_id, contact_id, false));--> statement-breakpoint
CREATE POLICY gw_tasks_update ON public.tasks FOR UPDATE TO groundwork_crm_app
  USING (public.gw_task_action(user_id, property_id, NULL, false))
  WITH CHECK (public.gw_task_action(user_id, property_id, contact_id, false));--> statement-breakpoint
CREATE POLICY gw_tasks_delete ON public.tasks FOR DELETE TO groundwork_crm_app
  USING (public.gw_task_action(user_id, property_id, NULL, true));
