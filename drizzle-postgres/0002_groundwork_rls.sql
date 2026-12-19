-- Epic 0: every tenant-owned table needs its own policy. The runtime login
-- receives this NOLOGIN role; the schema owner must never be used by routes.
DO $role$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'groundwork_app') THEN
    CREATE ROLE groundwork_app NOLOGIN NOBYPASSRLS;
  END IF;
END $role$;--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO groundwork_app;--> statement-breakpoint

-- These functions inspect only transaction-local values set after Clerk JWT
-- verification. They run as the schema owner to avoid recursive RLS lookups.
CREATE FUNCTION public.gw_actor_user_id() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  SELECT u.id FROM public.app_users AS u
  WHERE u.clerk_user_id = nullif(current_setting('request.jwt.claim.sub', true), '')
    AND current_setting('request.jwt.claim.gw_uv', true) ~ '^[1-9][0-9]*$'
    AND u.authz_version::text = current_setting('request.jwt.claim.gw_uv', true)
  LIMIT 1
$fn$;--> statement-breakpoint
CREATE FUNCTION public.gw_active_workspace_id() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  SELECT w.id FROM public.workspaces AS w
  JOIN public.workspace_members AS m ON m.workspace_id = w.id
  WHERE w.id = nullif(current_setting('request.jwt.claim.gw_wid', true), '')
    AND w.clerk_org_id = nullif(current_setting('request.jwt.claim.org_id', true), '')
    AND m.user_id = public.gw_actor_user_id()
    AND m.status = 'active'
    AND m.role = nullif(current_setting('request.jwt.claim.gw_wr', true), '')
    AND current_setting('request.jwt.claim.gw_mv', true) ~ '^[1-9][0-9]*$'
    AND m.authz_version::text = current_setting('request.jwt.claim.gw_mv', true)
  LIMIT 1
$fn$;--> statement-breakpoint
CREATE FUNCTION public.gw_workspace_manager() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  SELECT public.gw_active_workspace_id() IS NOT NULL
     AND current_setting('request.jwt.claim.gw_wr', true) IN ('owner', 'admin')
$fn$;--> statement-breakpoint
CREATE FUNCTION public.gw_project_visible(project_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  SELECT EXISTS (
    SELECT 1 FROM public.properties AS p
    WHERE p.id = project_id AND p.user_id = public.gw_active_workspace_id()
      AND (public.gw_workspace_manager() OR EXISTS (
        SELECT 1 FROM public.project_members AS pm
        WHERE pm.property_id = p.id AND pm.user_id = public.gw_actor_user_id()
      ))
  )
$fn$;--> statement-breakpoint
CREATE FUNCTION public.gw_system_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  SELECT EXISTS (
    SELECT 1 FROM public.app_users AS u
    WHERE u.id = public.gw_actor_user_id() AND u.is_system_admin = 1
      AND current_setting('request.jwt.claim.gw_sa', true) = 'true'
  )
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_actor_user_id() FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_active_workspace_id() FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_workspace_manager() FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_project_visible(text) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_system_admin() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_actor_user_id(), public.gw_active_workspace_id(), public.gw_workspace_manager(), public.gw_project_visible(text), public.gw_system_admin() TO groundwork_app;--> statement-breakpoint

ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.app_sessions ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.auth_rate_limits ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.project_contacts ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.project_analysis ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.project_cost_items ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.email_settings ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.email_verifications ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.password_reset_tokens ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.user_integrations ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.realie_integrations ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.property_enrichment ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

-- Account and legacy authentication tables remain inaccessible to the app role.
-- Clerk provisioning and audit writes will use narrowly scoped server routines.
GRANT SELECT ON public.workspaces, public.app_users, public.workspace_members,
  public.properties, public.contacts, public.tasks, public.project_members,
  public.project_contacts, public.project_analysis, public.project_cost_items,
  public.user_integrations, public.realie_integrations,
  public.property_enrichment, public.audit_events TO groundwork_app;--> statement-breakpoint
CREATE POLICY gw_workspaces_read ON public.workspaces FOR SELECT TO groundwork_app
  USING (id = public.gw_active_workspace_id());--> statement-breakpoint
CREATE POLICY gw_users_read ON public.app_users FOR SELECT TO groundwork_app
  USING (id = public.gw_actor_user_id() OR EXISTS (
    SELECT 1 FROM public.workspace_members AS m
    WHERE m.user_id = app_users.id AND m.workspace_id = public.gw_active_workspace_id()
      AND m.status = 'active'
  ));--> statement-breakpoint
CREATE POLICY gw_members_read ON public.workspace_members FOR SELECT TO groundwork_app
  USING (workspace_id = public.gw_active_workspace_id());--> statement-breakpoint
CREATE POLICY gw_properties_read ON public.properties FOR SELECT TO groundwork_app
  USING (public.gw_project_visible(id));--> statement-breakpoint
CREATE POLICY gw_contacts_read ON public.contacts FOR SELECT TO groundwork_app
  USING (user_id = public.gw_active_workspace_id());--> statement-breakpoint
CREATE POLICY gw_tasks_read ON public.tasks FOR SELECT TO groundwork_app
  USING (user_id = public.gw_active_workspace_id()
    AND (property_id IS NULL OR public.gw_project_visible(property_id))
    AND (contact_id IS NULL OR EXISTS (
      SELECT 1 FROM public.contacts AS c WHERE c.id = tasks.contact_id AND c.user_id = public.gw_active_workspace_id()
    )));--> statement-breakpoint
CREATE POLICY gw_project_members_read ON public.project_members FOR SELECT TO groundwork_app
  USING (public.gw_project_visible(property_id));--> statement-breakpoint
CREATE POLICY gw_project_contacts_read ON public.project_contacts FOR SELECT TO groundwork_app
  USING (public.gw_project_visible(property_id) AND EXISTS (
    SELECT 1 FROM public.contacts AS c WHERE c.id = project_contacts.contact_id AND c.user_id = public.gw_active_workspace_id()
  ));--> statement-breakpoint
CREATE POLICY gw_project_analysis_read ON public.project_analysis FOR SELECT TO groundwork_app
  USING (public.gw_project_visible(property_id));--> statement-breakpoint
CREATE POLICY gw_project_cost_items_read ON public.project_cost_items FOR SELECT TO groundwork_app
  USING (public.gw_project_visible(property_id));--> statement-breakpoint
CREATE POLICY gw_rentcast_read ON public.user_integrations FOR SELECT TO groundwork_app
  USING (user_id = public.gw_active_workspace_id() AND public.gw_workspace_manager());--> statement-breakpoint
CREATE POLICY gw_realie_read ON public.realie_integrations FOR SELECT TO groundwork_app
  USING (user_id = public.gw_active_workspace_id() AND public.gw_workspace_manager());--> statement-breakpoint
CREATE POLICY gw_enrichment_read ON public.property_enrichment FOR SELECT TO groundwork_app
  USING (user_id = public.gw_active_workspace_id() AND public.gw_project_visible(property_id));--> statement-breakpoint
CREATE POLICY gw_audit_read ON public.audit_events FOR SELECT TO groundwork_app
  USING (public.gw_system_admin() OR (workspace_id = public.gw_active_workspace_id() AND public.gw_workspace_manager()));
