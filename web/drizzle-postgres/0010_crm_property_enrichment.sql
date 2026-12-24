CREATE FUNCTION public.gw_crm_enrichment_settings(project_id text)
RETURNS TABLE (rentcast_ciphertext text, rentcast_iv text, comp_count integer, search_radius integer,
  realie_ciphertext text, realie_iv text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  SELECT r.rentcast_ciphertext, r.rentcast_iv, coalesce(r.comp_count, 5),
    coalesce(r.search_radius, 3), e.ciphertext, e.iv
  FROM (SELECT public.gw_active_workspace_id() AS id) w
  LEFT JOIN public.user_integrations r ON r.user_id = w.id
  LEFT JOIN public.realie_integrations e ON e.user_id = w.id
  WHERE w.id IS NOT NULL AND public.gw_project_action(project_id, 'refresh')
$fn$;--> statement-breakpoint
CREATE FUNCTION public.gw_crm_store_enrichment(project_id text, profile text, import_status text, warning text,
  listing_price bigint, estimated_price bigint, changed_at text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE tenant_id text := public.gw_active_workspace_id();
BEGIN
  IF tenant_id IS NULL OR NOT public.gw_project_action(project_id, 'refresh')
    OR import_status NOT IN ('complete','partial','error')
  THEN
    RETURN false;
  END IF;
  INSERT INTO public.property_enrichment (property_id, user_id, data_json, status, message, fetched_at, updated_at)
  VALUES (project_id, tenant_id, profile, import_status, warning,
    CASE WHEN profile IS NOT NULL THEN changed_at END, changed_at)
  ON CONFLICT (property_id) DO UPDATE SET data_json = coalesce(excluded.data_json, property_enrichment.data_json),
    status = excluded.status, message = excluded.message, fetched_at = coalesce(excluded.fetched_at, property_enrichment.fetched_at),
    updated_at = excluded.updated_at
  WHERE property_enrichment.user_id = tenant_id;
  IF profile IS NOT NULL THEN
    UPDATE public.properties SET asking_price = coalesce(asking_price, listing_price),
      arv = coalesce(arv, estimated_price), updated_at = changed_at
      WHERE id = project_id AND user_id = tenant_id;
  END IF;
  RETURN true;
END
$fn$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.gw_crm_enrichment_settings(text),
  public.gw_crm_store_enrichment(text,text,text,text,bigint,bigint,text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gw_crm_enrichment_settings(text),
  public.gw_crm_store_enrichment(text,text,text,text,bigint,bigint,text) TO groundwork_crm_app;
