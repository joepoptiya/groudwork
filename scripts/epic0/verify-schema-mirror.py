#!/usr/bin/env python3
"""Check that the staging Postgres schema can receive every current D1 column."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sqlite = json.loads((ROOT / "drizzle/meta/0010_snapshot.json").read_text())
postgres = json.loads((ROOT / "drizzle-postgres/meta/0000_snapshot.json").read_text())
issues = []

for name, old_table in sqlite["tables"].items():
    new_table = postgres["tables"].get(f"public.{name}")
    if not new_table:
        issues.append(f"Missing table: {name}")
        continue
    for column_name, old_column in old_table["columns"].items():
        new_column = new_table["columns"].get(column_name)
        if not new_column:
            issues.append(f"Missing column: {name}.{column_name}")
        elif not old_column["notNull"] and new_column["notNull"]:
            issues.append(f"Nullable D1 column became required: {name}.{column_name}")

print(f"D1 tables: {len(sqlite['tables'])}; Postgres tables: {len(postgres['tables'])}")
if issues:
    print("\n".join(issues))
    raise SystemExit(1)
print("All D1 columns have compatible Postgres destinations.")
