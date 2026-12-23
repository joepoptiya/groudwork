#!/usr/bin/env python3
"""Report aggregate migration readiness for a local D1/SQLite export.

Prints counts and relationship errors only. Never prints names, emails, hashes,
tokens, addresses, or encrypted integration values.
"""

import argparse
import json
import sqlite3
from pathlib import Path

TABLES = (
    "workspaces", "app_users", "workspace_members", "app_sessions",
    "auth_rate_limits", "contacts", "properties", "tasks", "project_members",
    "project_contacts", "project_analysis", "project_cost_items", "email_settings",
    "email_verifications", "password_reset_tokens", "user_integrations",
    "realie_integrations", "property_enrichment",
)

CHECKS = {
    "members_without_workspace": "SELECT count(*) FROM workspace_members m LEFT JOIN workspaces w ON w.id=m.workspace_id WHERE w.id IS NULL",
    "members_without_user": "SELECT count(*) FROM workspace_members m LEFT JOIN app_users u ON u.id=m.user_id WHERE u.id IS NULL",
    "properties_without_workspace": "SELECT count(*) FROM properties p LEFT JOIN workspaces w ON w.id=p.user_id WHERE w.id IS NULL",
    "contacts_without_workspace": "SELECT count(*) FROM contacts c LEFT JOIN workspaces w ON w.id=c.user_id WHERE w.id IS NULL",
    "tasks_without_workspace": "SELECT count(*) FROM tasks t LEFT JOIN workspaces w ON w.id=t.user_id WHERE w.id IS NULL",
    "tasks_without_property": "SELECT count(*) FROM tasks t LEFT JOIN properties p ON p.id=t.property_id WHERE t.property_id IS NOT NULL AND p.id IS NULL",
    "tasks_without_contact": "SELECT count(*) FROM tasks t LEFT JOIN contacts c ON c.id=t.contact_id WHERE t.contact_id IS NOT NULL AND c.id IS NULL",
    "project_members_without_property": "SELECT count(*) FROM project_members m LEFT JOIN properties p ON p.id=m.property_id WHERE p.id IS NULL",
    "project_members_without_user": "SELECT count(*) FROM project_members m LEFT JOIN app_users u ON u.id=m.user_id WHERE u.id IS NULL",
    "project_contacts_without_property": "SELECT count(*) FROM project_contacts pc LEFT JOIN properties p ON p.id=pc.property_id WHERE p.id IS NULL",
    "project_contacts_without_contact": "SELECT count(*) FROM project_contacts pc LEFT JOIN contacts c ON c.id=pc.contact_id WHERE c.id IS NULL",
    "analysis_without_property": "SELECT count(*) FROM project_analysis a LEFT JOIN properties p ON p.id=a.property_id WHERE p.id IS NULL",
    "costs_without_property": "SELECT count(*) FROM project_cost_items i LEFT JOIN properties p ON p.id=i.property_id WHERE p.id IS NULL",
    "enrichment_without_property": "SELECT count(*) FROM property_enrichment e LEFT JOIN properties p ON p.id=e.property_id WHERE p.id IS NULL",
    "duplicate_workspace_memberships": "SELECT count(*) FROM (SELECT workspace_id,user_id FROM workspace_members GROUP BY workspace_id,user_id HAVING count(*)>1)",
}


def inventory(path: Path) -> dict:
    uri = f"file:{path.resolve()}?mode=ro"
    with sqlite3.connect(uri, uri=True) as db:
        existing = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        missing = sorted(set(TABLES) - existing)
        if missing:
            return {"source": "local SQLite export", "missing_tables": missing, "ready": False}
        counts = {table: db.execute(f'SELECT count(*) FROM "{table}"').fetchone()[0] for table in TABLES}
        problems = {key: db.execute(sql).fetchone()[0] for key, sql in CHECKS.items()}
        stages = {str(stage): count for stage, count in db.execute("SELECT stage,count(*) FROM properties GROUP BY stage")}
        return {
            "source": "local SQLite export",
            "table_counts": counts,
            "legacy_deal_stages": stages,
            "closed_rows_needing_project_review": stages.get("Closed", 0),
            "relationship_errors": problems,
            "ready": not any(problems.values()),
        }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("database", type=Path, help="Path to a local D1 SQLite export")
    args = parser.parse_args()
    if not args.database.is_file():
        parser.error("Database file does not exist")
    print(json.dumps(inventory(args.database), indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
