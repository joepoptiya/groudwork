CREATE FUNCTION public.gw_crm_admin_snapshot(event_id text, accessed_at text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
BEGIN
  IF NOT public.gw_system_admin() THEN
    RAISE EXCEPTION 'System admin access required' USING ERRCODE='42501';
  END IF;
  INSERT INTO public.audit_events (id,actor_user_id,action,subject_type,created_at)
    VALUES (event_id,public.gw_actor_user_id(),'platform.data_read','platform',accessed_at);
  RETURN jsonb_build_object(
    'spaces', (SELECT coalesce(jsonb_agg(to_jsonb(view_rows)), '[]'::jsonb) FROM (SELECT w.*, (SELECT COUNT(*) FROM public.workspace_members WHERE workspace_id = w.id) AS members, (SELECT COUNT(*) FROM public.properties WHERE user_id = w.id) AS properties, (SELECT COUNT(*) FROM public.contacts WHERE user_id = w.id) AS contacts, (SELECT COUNT(*) FROM public.tasks WHERE user_id = w.id) AS tasks FROM public.workspaces w ORDER BY w.created_at DESC) view_rows),
    'accounts', (SELECT coalesce(jsonb_agg(to_jsonb(view_rows)), '[]'::jsonb) FROM (SELECT u.id, u.email, u.name, u.is_system_admin, u.must_change_password, m.role, m.status, w.name AS workspace, (SELECT COUNT(*) FROM public.workspace_members am WHERE am.workspace_id = m.workspace_id AND am.role IN ('owner', 'admin') AND am.status = 'active') AS active_admins, (SELECT COUNT(*) FROM public.project_members pm WHERE pm.user_id = u.id AND pm.role = 'owner') AS owned_projects FROM public.app_users u LEFT JOIN public.workspace_members m ON m.user_id = u.id LEFT JOIN public.workspaces w ON w.id = m.workspace_id ORDER BY w.name, u.email) view_rows),
    'properties', (SELECT coalesce(jsonb_agg(to_jsonb(view_rows)), '[]'::jsonb) FROM (SELECT p.id, w.name AS workspace, p.address, p.city, p.state, p.stage, p.asking_price, p.arv FROM public.properties p LEFT JOIN public.workspaces w ON w.id = p.user_id ORDER BY p.updated_at DESC) view_rows),
    'contacts', (SELECT coalesce(jsonb_agg(to_jsonb(view_rows)), '[]'::jsonb) FROM (SELECT c.id, w.name AS workspace, c.name, c.role, c.email FROM public.contacts c LEFT JOIN public.workspaces w ON w.id = c.user_id ORDER BY c.updated_at DESC) view_rows),
    'tasks', (SELECT coalesce(jsonb_agg(to_jsonb(view_rows)), '[]'::jsonb) FROM (SELECT t.id, w.name AS workspace, t.title, t.notes, t.status, t.due_date FROM public.tasks t LEFT JOIN public.workspaces w ON w.id = t.user_id ORDER BY t.updated_at DESC) view_rows),
    'analysis', (SELECT coalesce(jsonb_agg(to_jsonb(view_rows)), '[]'::jsonb) FROM (SELECT pa.property_id AS id, p.address, w.name AS workspace, COALESCE(pa.purchase_price, p.offer_price, p.asking_price) AS purchase_price, COALESCE(pa.arv, p.arv) AS arv, pa.closing_costs, pa.holding_costs, pa.selling_cost_percent, pa.financing_costs, pa.other_costs FROM public.project_analysis pa JOIN public.properties p ON p.id = pa.property_id LEFT JOIN public.workspaces w ON w.id = p.user_id ORDER BY pa.updated_at DESC) view_rows),
    'costs', (SELECT coalesce(jsonb_agg(to_jsonb(view_rows)), '[]'::jsonb) FROM (SELECT pci.id, p.address, w.name AS workspace, pci.category, pci.description, pci.quantity, pci.unit_cost FROM public.project_cost_items pci JOIN public.properties p ON p.id = pci.property_id LEFT JOIN public.workspaces w ON w.id = p.user_id ORDER BY pci.updated_at DESC) view_rows),
    'imports', (SELECT coalesce(jsonb_agg(to_jsonb(view_rows)), '[]'::jsonb) FROM (SELECT pe.property_id, p.address, w.name AS workspace, pe.status, pe.fetched_at, pe.data_json FROM public.property_enrichment pe LEFT JOIN public.properties p ON p.id = pe.property_id LEFT JOIN public.workspaces w ON w.id = pe.user_id ORDER BY pe.updated_at DESC) view_rows)
  );
END
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_crm_admin_snapshot(text,text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_crm_admin_snapshot(text,text) TO groundwork_crm_app;
--> statement-breakpoint
CREATE FUNCTION public.gw_crm_bootstrap_organization(workspace_name text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
BEGIN
  IF EXISTS (SELECT 1 FROM public.audit_events
    WHERE action='platform.workspace_deleted'
      AND subject_id=current_setting('request.jwt.claim.gw_wid',true)) THEN RETURN false; END IF;
  RETURN public.gw_bootstrap_clerk_workspace(workspace_name);
END
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_crm_bootstrap_organization(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_crm_bootstrap_organization(text) TO groundwork_crm_app;--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.gw_bootstrap_clerk_workspace(text) FROM groundwork_app;--> statement-breakpoint
CREATE FUNCTION public.gw_crm_admin_delete(kind text, record_id text, confirmation text,
  event_id text, changed_at text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE workspace_name text;
DECLARE recorded_actor text := public.gw_actor_user_id();
BEGIN
  IF NOT public.gw_system_admin() THEN
    RAISE EXCEPTION 'System admin access required' USING ERRCODE='42501';
  END IF;
  CASE kind
    WHEN 'workspace' THEN
      SELECT w.name INTO workspace_name FROM public.workspaces w WHERE w.id=record_id FOR UPDATE;
      IF NOT FOUND THEN RETURN false; END IF;
      IF workspace_name IS DISTINCT FROM confirmation THEN
        RAISE EXCEPTION 'Type the workspace name exactly to confirm deletion' USING ERRCODE='22023';
      END IF;
      DELETE FROM public.property_enrichment WHERE user_id=record_id;
      DELETE FROM public.project_analysis a USING public.properties p WHERE a.property_id=p.id AND p.user_id=record_id;
      DELETE FROM public.project_cost_items c USING public.properties p WHERE c.property_id=p.id AND p.user_id=record_id;
      DELETE FROM public.tasks WHERE user_id=record_id;
      DELETE FROM public.project_contacts c USING public.properties p WHERE c.property_id=p.id AND p.user_id=record_id;
      DELETE FROM public.project_members m USING public.properties p WHERE m.property_id=p.id AND p.user_id=record_id;
      DELETE FROM public.properties WHERE user_id=record_id;
      DELETE FROM public.contacts WHERE user_id=record_id;
      DELETE FROM public.user_integrations WHERE user_id=record_id;
      DELETE FROM public.realie_integrations WHERE user_id=record_id;
      DELETE FROM public.app_sessions WHERE workspace_id=record_id;
      DELETE FROM public.workspace_members WHERE workspace_id=record_id;
      DELETE FROM public.workspaces WHERE id=record_id;
    WHEN 'user' THEN
      PERFORM 1 FROM public.app_users u WHERE u.id=record_id AND u.is_system_admin=0 FOR UPDATE;
      IF NOT FOUND THEN RETURN false; END IF;
      IF EXISTS (SELECT 1 FROM public.workspace_members m
        WHERE m.user_id=record_id AND m.status='active' AND (m.role='owner' OR
          m.role='admin' AND NOT EXISTS (SELECT 1 FROM public.workspace_members other
            WHERE other.workspace_id=m.workspace_id AND other.user_id<>record_id
              AND other.status='active' AND other.role IN ('owner','admin'))))
        OR EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.user_id=record_id AND pm.role='owner')
      THEN
        RAISE EXCEPTION 'Transfer ownership before removing this account' USING ERRCODE='23514';
      END IF;
      DELETE FROM public.project_members WHERE user_id=record_id;
      DELETE FROM public.app_sessions WHERE user_id=record_id;
      DELETE FROM public.email_verifications WHERE user_id=record_id;
      DELETE FROM public.password_reset_tokens WHERE user_id=record_id;
      UPDATE public.workspace_members SET status='removed',authz_version=authz_version+1 WHERE user_id=record_id;
      UPDATE public.app_users SET authz_version=authz_version+1,updated_at=changed_at WHERE id=record_id;
    WHEN 'property' THEN
      PERFORM 1 FROM public.properties WHERE id=record_id FOR UPDATE;
      IF NOT FOUND THEN RETURN false; END IF;
      DELETE FROM public.property_enrichment WHERE property_id=record_id;
      DELETE FROM public.project_analysis WHERE property_id=record_id;
      DELETE FROM public.project_cost_items WHERE property_id=record_id;
      DELETE FROM public.tasks WHERE property_id=record_id;
      DELETE FROM public.project_contacts WHERE property_id=record_id;
      DELETE FROM public.project_members WHERE property_id=record_id;
      DELETE FROM public.properties WHERE id=record_id;
    WHEN 'contact' THEN
      PERFORM 1 FROM public.contacts WHERE id=record_id FOR UPDATE;
      IF NOT FOUND THEN RETURN false; END IF;
      DELETE FROM public.project_contacts WHERE contact_id=record_id;
      UPDATE public.properties SET seller_id=NULL,updated_at=changed_at WHERE seller_id=record_id;
      UPDATE public.tasks SET contact_id=NULL,updated_at=changed_at WHERE contact_id=record_id;
      DELETE FROM public.contacts WHERE id=record_id;
    WHEN 'task' THEN DELETE FROM public.tasks WHERE id=record_id;
    WHEN 'analysis' THEN DELETE FROM public.project_analysis WHERE property_id=record_id;
    WHEN 'cost_item' THEN DELETE FROM public.project_cost_items WHERE id=record_id;
    WHEN 'import' THEN DELETE FROM public.property_enrichment WHERE property_id=record_id;
    ELSE RAISE EXCEPTION 'Invalid record type' USING ERRCODE='22023';
  END CASE;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.audit_events (id,actor_user_id,action,subject_type,subject_id,created_at)
    VALUES (event_id,recorded_actor,'platform.' || kind || '_deleted',kind,record_id,changed_at);
  RETURN true;
END
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_crm_admin_delete(text,text,text,text,text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_crm_admin_delete(text,text,text,text,text) TO groundwork_crm_app;
