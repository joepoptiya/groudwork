-- Preserve access to existing deals while introducing project assignments.
WITH chosen AS MATERIALIZED (
  SELECT id, row_number() OVER (PARTITION BY workspace_id ORDER BY created_at, id) AS rank
  FROM workspace_members m WHERE role = 'admin' AND NOT EXISTS (
    SELECT 1 FROM workspace_members owner WHERE owner.workspace_id = m.workspace_id AND owner.role = 'owner'
  )
)
UPDATE workspace_members SET role = 'owner' WHERE id IN (SELECT id FROM chosen WHERE rank = 1);
--> statement-breakpoint
CREATE UNIQUE INDEX workspace_members_one_owner ON workspace_members (workspace_id) WHERE role = 'owner';
--> statement-breakpoint
UPDATE workspace_members SET can_create_projects = 1 WHERE role = 'editor';
--> statement-breakpoint
UPDATE workspace_members SET role = 'member' WHERE role IN ('editor', 'viewer');
--> statement-breakpoint
INSERT INTO project_members (id, property_id, user_id, role, specialty, grants_json, created_at)
SELECT lower(hex(randomblob(16))), p.id, m.user_id,
  CASE m.role WHEN 'owner' THEN 'owner' WHEN 'admin' THEN 'admin'
    WHEN 'member' THEN CASE m.can_create_projects WHEN 1 THEN 'contributor' ELSE 'viewer' END
    ELSE 'viewer' END,
  NULL, '[]', p.created_at
FROM properties p JOIN workspace_members m ON m.workspace_id = p.user_id
WHERE m.status = 'active';
--> statement-breakpoint
INSERT OR IGNORE INTO project_contacts (property_id, contact_id)
SELECT p.id, p.seller_id FROM properties p WHERE p.seller_id IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX project_members_one_owner ON project_members (property_id) WHERE role = 'owner';
