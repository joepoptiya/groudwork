import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const directory = resolve("src/server/db/migrations");
const files = (await readdir(directory)).filter(name => /^\d{4}_.*\.sql$/.test(name)).sort();
assert.ok(files.length >= 1, "Expected at least one Postgres migration");
const pg = await PGlite.create("memory://");

try {
  for (const file of files) await pg.exec(await readFile(resolve(directory, file), "utf8"));
  await pg.exec(`
    INSERT INTO workspaces (id, name, slug, created_at) VALUES
      ('w1', 'Test firm one', 'test-one', '2026-12-18T00:00:00Z'),
      ('w2', 'Test firm two', 'test-two', '2026-12-18T00:00:00Z');
    INSERT INTO app_users (id, clerk_user_id, email, name, password_hash, created_at, updated_at)
      VALUES ('u1', 'clerk-test-one', 'sample@example.test', 'Sample', NULL, '2026-12-18T00:00:00Z', '2026-12-18T00:00:00Z');
    INSERT INTO workspace_members (id, workspace_id, user_id, role, created_at) VALUES
      ('m1', 'w1', 'u1', 'owner', '2026-12-18T00:00:00Z'),
      ('m2', 'w2', 'u1', 'viewer', '2026-12-18T00:00:00Z');
    INSERT INTO properties (id, user_id, address, city, state, property_type, stage, asking_price, created_at, updated_at)
      VALUES ('p1', 'w1', '1 Test Way', 'Seattle', 'WA', 'Single family', 'Closed', 9223372036854775807, '2026-12-18T00:00:00Z', '2026-12-18T00:00:00Z');
    INSERT INTO audit_events (id, workspace_id, actor_user_id, actor_clerk_id, action, subject_type, subject_id, summary, created_at)
      VALUES ('a1', 'w1', 'u1', 'clerk-test-one', 'project.created', 'property', 'p1', '{"stage":"Closed"}', '2026-12-18T00:00:00Z');
  `);
  const [result] = await pg.exec(`SELECT
    (SELECT count(*) FROM workspace_members WHERE user_id='u1') AS memberships,
    (SELECT asking_price::text FROM properties WHERE id='p1') AS asking_price,
    (SELECT authz_version FROM app_users WHERE id='u1') AS user_version,
    (SELECT authz_version FROM workspace_members WHERE id='m1') AS membership_version,
    (SELECT summary->>'stage' FROM audit_events WHERE id='a1') AS audit_stage;
  `);
  assert.deepEqual(result.rows[0], { memberships: 2, asking_price: "9223372036854775807", user_version: 1, membership_version: 1, audit_stage: "Closed" });

  await pg.exec("UPDATE workspaces SET clerk_org_id='org_test_one' WHERE id='w1';");
  let rejectedDuplicateOrg = false;
  try { await pg.exec("UPDATE workspaces SET clerk_org_id='org_test_one' WHERE id='w2';"); }
  catch { rejectedDuplicateOrg = true; }
  assert.equal(rejectedDuplicateOrg, true, "A Clerk Organization must map to only one workspace");

  let rejectedDuplicate = false;
  try {
    await pg.exec("INSERT INTO workspace_members (id, workspace_id, user_id, role, created_at) VALUES ('m3', 'w1', 'u1', 'viewer', '2026-12-18T00:00:00Z');");
  } catch { rejectedDuplicate = true; }
  assert.equal(rejectedDuplicate, true, "Duplicate membership must fail");

  for (const mutation of ["UPDATE audit_events SET action='changed' WHERE id='a1'", "DELETE FROM audit_events WHERE id='a1'"]) {
    let rejectedMutation = false;
    try { await pg.exec(`${mutation};`); } catch { rejectedMutation = true; }
    assert.equal(rejectedMutation, true, "Audit events must be append-only");
  }
  console.log("Postgres migrations applied; multi-workspace membership, large monetary values, RBAC versions, Clerk Organization uniqueness, and immutable audit events passed.");
} finally {
  await pg.close();
}
