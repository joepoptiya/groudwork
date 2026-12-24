import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { PGlite } = require('@electric-sql/pglite');
const p = await PGlite.create('memory://');
const root = fileURLToPath(new URL('..', import.meta.url));
const t = '2026-12-18T00:00:00Z';
async function rows(sql) { return (await p.query(sql)).rows; }
async function asApp(claims, fn, role = 'groundwork_app') {
  await p.exec('BEGIN;');
  await p.exec(role === 'groundwork_crm_app' ? 'SET LOCAL ROLE groundwork_crm_app' : 'SET LOCAL ROLE groundwork_app');
  try {
    for (const [key,value] of Object.entries(claims)) await p.query('SELECT set_config($1, $2, true)', [`request.jwt.claim.${key}`, String(value)]);
    await fn();
  } finally { await p.exec('ROLLBACK;'); }
}
try {
  for (const f of ['0000_empty_tomorrow_man.sql','0001_whole_marvel_boy.sql']) await p.exec(await readFile(`${root}/src/server/db/migrations/${f}`, 'utf8'));
  await p.exec(await readFile(`${root}/src/server/db/migrations/0002_groundwork_rls.sql`, 'utf8'));
  await p.exec(await readFile(`${root}/src/server/db/migrations/0003_project_read_permissions.sql`, 'utf8'));
  await p.exec(`
    INSERT INTO workspaces(id,name,clerk_org_id,created_at) VALUES ('w1','One','org1','${t}'),('w2','Two','org2','${t}');
    INSERT INTO app_users(id,clerk_user_id,email,name,created_at,updated_at) VALUES ('u1','clerk1','a@example.test','A','${t}','${t}'),('u2','clerk2','b@example.test','B','${t}','${t}'),('u3','clerk3','c@example.test','C','${t}','${t}'),('u4','clerk4','d@example.test','D','${t}','${t}');
    INSERT INTO workspace_members(id,workspace_id,user_id,role,created_at) VALUES ('m1','w1','u1','member','${t}'),('m2','w2','u2','owner','${t}'),('m3','w1','u3','owner','${t}'),('m4','w1','u4','member','${t}');
    INSERT INTO properties(id,user_id,address,city,state,property_type,stage,created_at,updated_at) VALUES ('p1','w1','One','City','WA','Single family','New lead','${t}','${t}'),('p2','w1','Two','City','WA','Single family','New lead','${t}','${t}'),('p3','w2','Three','City','WA','Single family','New lead','${t}','${t}');
    INSERT INTO project_members(id,property_id,user_id,role,specialty,grants_json,created_at) VALUES ('pm1','p1','u1','contributor','analyst','[\"view_costing\"]','${t}'),('pm2','p3','u2','owner',NULL,'[]','${t}'),('pm3','p1','u4','viewer',NULL,'[]','${t}');
    INSERT INTO contacts(id,user_id,name,role,created_at,updated_at) VALUES ('c1','w1','Contact One','seller','${t}','${t}'),('c2','w2','Contact Two','seller','${t}','${t}');
    INSERT INTO tasks(id,user_id,title,status,property_id,created_at,updated_at) VALUES ('t1','w1','One','open','p1','${t}','${t}'),('t2','w1','Two','open','p2','${t}','${t}'),('t3','w2','Three','open','p3','${t}','${t}');
    INSERT INTO project_analysis(property_id,updated_at) VALUES ('p1','${t}'),('p2','${t}'),('p3','${t}');
    INSERT INTO project_cost_items(id,property_id,category,description,created_at,updated_at) VALUES ('ci1','p1','materials','One','${t}','${t}'),('ci2','p2','materials','Two','${t}','${t}'),('ci3','p3','materials','Three','${t}','${t}');
    INSERT INTO project_contacts(property_id,contact_id) VALUES ('p1','c1'),('p3','c2');
    INSERT INTO property_enrichment(property_id,user_id,status,updated_at) VALUES ('p1','w1','ok','${t}'),('p2','w1','ok','${t}'),('p3','w2','ok','${t}');
    INSERT INTO user_integrations(user_id,rentcast_ciphertext,rentcast_iv,rentcast_last_four,updated_at) VALUES ('w1','secret','iv','1234','${t}'),('w2','secret','iv','1234','${t}');
    INSERT INTO realie_integrations(user_id,ciphertext,iv,last_four,updated_at) VALUES ('w1','secret','iv','1234','${t}'),('w2','secret','iv','1234','${t}');
    INSERT INTO audit_events(id,workspace_id,action,subject_type,created_at) VALUES ('a1','w1','test','project','${t}'),('a2','w2','test','project','${t}');
  `);
  await p.exec(await readFile(`${root}/src/server/db/migrations/0005_crm_task_writes.sql`, 'utf8'));
  await p.exec(await readFile(`${root}/src/server/db/migrations/0006_workspace_integration_writes.sql`, 'utf8'));
  const insertTask = (id, workspace, project, contact) => p.query(
    "INSERT INTO tasks (id, user_id, title, status, property_id, contact_id, created_at, updated_at) VALUES ($1, $2, 'Fixture', 'Open', $3, $4, $5, $5) RETURNING id",
    [id, workspace, project, contact, t],
  );
  const rls = await rows("SELECT count(*)::int AS n FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r' AND relrowsecurity");
  assert.equal(rls[0].n, 19);
  const deniedTables = ['app_sessions','auth_rate_limits','email_settings','email_verifications','password_reset_tokens'];
  for (const table of deniedTables) assert.equal((await rows(`SELECT has_table_privilege('groundwork_app','public.${table}','SELECT') AS allowed`))[0].allowed, false, table);
  await asApp({}, async () => {
    for (const table of ['workspaces','app_users','workspace_members','properties','contacts','tasks','project_members','project_contacts','project_analysis','project_cost_items','property_enrichment','audit_events']) assert.equal((await rows(`SELECT count(*)::int AS n FROM ${table}`))[0].n, 0, `${table} without claims`);
    assert.equal((await rows('SELECT rolbypassrls FROM pg_roles WHERE rolname=current_user'))[0].rolbypassrls, false);
  });
  const c1={sub:'clerk1',gw_uv:1,org_id:'org1',gw_wid:'w1',gw_wr:'member',gw_mv:1};
  await asApp(c1, async () => {
    for (const [table,expected] of Object.entries({workspaces:1,app_users:3,workspace_members:3,properties:1,contacts:1,tasks:1,project_members:2,project_contacts:1,project_analysis:1,project_cost_items:1,property_enrichment:1,audit_events:0})) assert.equal((await rows(`SELECT count(*)::int AS n FROM ${table}`))[0].n, expected, `${table} member`);
    assert.deepEqual((await rows('SELECT id FROM properties')).map(x=>x.id),['p1']);
  });
  const viewer={sub:'clerk4',gw_uv:1,org_id:'org1',gw_wid:'w1',gw_wr:'member',gw_mv:1};
  await asApp(viewer, async()=>{
    for (const table of ['contacts','tasks','project_members','project_contacts','project_analysis','project_cost_items']) assert.equal((await rows(`SELECT count(*)::int AS n FROM ${table}`))[0].n,0, `${table} viewer`);
    assert.deepEqual((await rows('SELECT id FROM properties')).map(x=>x.id),['p1']);
    for (const sql of ['SELECT password_hash FROM app_users','SELECT offer_price FROM properties','SELECT ciphertext FROM user_integrations']) {
      let denied=false; try {await rows(sql);} catch {denied=true;}
      assert.equal(denied,true, `sensitive column ${sql}`);
    }
  });
  await asApp({...c1,gw_wid:'w2'}, async()=>assert.equal((await rows('SELECT count(*)::int AS n FROM properties'))[0].n,0));
  await asApp({...c1,gw_mv:2}, async()=>assert.equal((await rows('SELECT count(*)::int AS n FROM properties'))[0].n,0));
  await asApp({...c1,gw_uv:2}, async()=>assert.equal((await rows('SELECT count(*)::int AS n FROM properties'))[0].n,0));
  const owner={sub:'clerk3',gw_uv:1,org_id:'org1',gw_wid:'w1',gw_wr:'owner',gw_mv:1};
  await asApp(owner, async()=>{
    assert.equal((await rows('SELECT count(*)::int AS n FROM properties'))[0].n,2);
    assert.equal((await rows('SELECT count(*)::int AS n FROM audit_events'))[0].n,1);
  });
  await asApp(c1, async()=>{
    let denied=false;
    try {await p.exec(`DELETE FROM properties WHERE id='p1'`);} catch { denied=true; }
    assert.equal(denied,true,'app role cannot mutate');
  });
  const writeRole = 'groundwork_crm_app';
  await asApp(c1, async () => {
    assert.deepEqual((await insertTask('new', 'w1', 'p1', 'c1')).rows, [{ id: 'new' }]);
    assert.deepEqual(await rows("UPDATE tasks SET title = 'changed' WHERE id = 'new' RETURNING title"), [{ title: 'changed' }]);
    assert.deepEqual(await rows("DELETE FROM tasks WHERE id = 'new' RETURNING id"), []);
  }, writeRole);
  for (const [claims, workspace, project, contact] of [
    [c1, 'w1', 'p2', null], [c1, 'w2', 'p3', null], [c1, 'w1', 'p1', 'c2'],
    [c1, 'w1', null, null], [viewer, 'w1', 'p1', null],
    [{ ...c1, gw_mv: 2 }, 'w1', 'p1', null], [owner, 'w1', 'p3', null],
  ]) {
    await asApp(claims, async () => {
      await assert.rejects(() => insertTask('denied', workspace, project, contact), { code: '42501' });
    }, writeRole);
  }
  await asApp(owner, async () => {
    assert.deepEqual((await insertTask('workspace-task', 'w1', null, null)).rows, [{ id: 'workspace-task' }]);
    assert.deepEqual(await rows("DELETE FROM tasks WHERE id = 't1' RETURNING id"), [{ id: 't1' }]);
    assert.deepEqual(await rows("DELETE FROM tasks WHERE id = 't3' RETURNING id"), []);
  }, writeRole);
  await asApp(c1, async () => {
    await assert.rejects(() => rows("UPDATE tasks SET property_id = 'p3' WHERE id = 't1' RETURNING id"), { code: '42501' });
  }, writeRole);
  for (const [table, ciphertext, keyHint] of [
    ['user_integrations', 'rentcast_ciphertext', 'rentcast_last_four'],
    ['realie_integrations', 'ciphertext', 'last_four'],
  ]) {
    await asApp(owner, async () => {
      const owned = await rows(`UPDATE ${table} SET ${keyHint} = '5678' WHERE user_id = 'w1' RETURNING ${keyHint}`);
      assert.deepEqual(owned, [{ [keyHint]: '5678' }]);
      assert.deepEqual(await rows(`DELETE FROM ${table} WHERE user_id = 'w2' RETURNING user_id`), []);
      await assert.rejects(() => rows(`SELECT ${ciphertext} FROM ${table}`), { code: '42501' });
    }, writeRole);
    await asApp(c1, async () => {
      assert.deepEqual(await rows(`UPDATE ${table} SET ${keyHint} = '5678' WHERE user_id = 'w1' RETURNING ${keyHint}`), []);
    }, writeRole);
    await asApp({ ...owner, gw_mv: 2 }, async () => {
      assert.deepEqual(await rows(`DELETE FROM ${table} WHERE user_id = 'w1' RETURNING user_id`), []);
    }, writeRole);
  }
  await p.exec(await readFile(`${root}/src/server/db/migrations/0007_crm_workspace_read.sql`, 'utf8'));
  await p.exec(await readFile(`${root}/src/server/db/migrations/0008_crm_create_property.sql`, 'utf8'));
  await p.exec("UPDATE properties SET offer_price=1234, rehab_cost=456, seller_id='c1' WHERE id='p1'");
  await asApp(viewer, async () => {
    assert.deepEqual(await rows('SELECT id, offer_price, rehab_cost, seller_id FROM gw_crm_workspace_properties()'),
      [{ id: 'p1', offer_price: null, rehab_cost: null, seller_id: null }]);
  }, writeRole);
  const newProperty = {
    address: "12 Fixture Lane", city: "Seattle", state: "WA", zip: "98101", stage: "New lead",
  };
  const createProperty = input => p.query(
    "SELECT public.gw_crm_create_property('created', 'created-member', $1::jsonb, $2) AS id", [JSON.stringify(input), t],
  );
  await asApp(c1, async () => {
    await assert.rejects(() => createProperty(newProperty), { code: '42501' });
  }, writeRole);
  await asApp(owner, async () => {
    assert.deepEqual((await createProperty({ ...newProperty, seller_id: 'c1' })).rows, [{ id: 'created' }]);
    assert.deepEqual(await rows("SELECT project_role, seller_id FROM gw_crm_workspace_properties() WHERE id='created'"),
      [{ project_role: 'owner', seller_id: 'c1' }]);
    assert.deepEqual(await rows("SELECT action FROM audit_events WHERE subject_id='created'"), [{ action: 'project.created' }]);
  }, writeRole);
  await asApp(owner, async () => {
    await assert.rejects(() => createProperty({ ...newProperty, seller_id: 'c2' }), { code: '42501' });
  }, writeRole);
  for (const file of ['0009_crm_project_finance.sql', '0010_crm_property_enrichment.sql',
    '0011_crm_workspace_mutations.sql', '0012_crm_project_team.sql']) {
    await p.exec(await readFile(`${root}/src/server/db/migrations/${file}`, 'utf8'));
  }
  await asApp(owner, async () => {
    assert.deepEqual(await rows(`SELECT gw_crm_change_property('p1','{"address":"Updated"}'::jsonb,'now') AS changed`), [{ changed: true }]);
    assert.deepEqual(await rows(`SELECT gw_crm_change_property('p3','{"address":"Blocked"}'::jsonb,'now') AS changed`), [{ changed: false }]);
    assert.deepEqual(await rows(`SELECT gw_crm_save_contact('new-c','{"name":"New Contact"}'::jsonb,'p1','now',false) AS changed`), [{ changed:true }]);
    assert.deepEqual(await rows("SELECT gw_crm_delete_contact('new-c') AS changed"), [{ changed:true }]);
    assert.deepEqual(await rows("SELECT gw_crm_change_project_team('p1','new-m','u4','viewer',NULL,'[]','now') AS changed"), [{ changed:true }]);
    assert.deepEqual(await rows("SELECT role FROM gw_crm_project_team('p1') WHERE user_id='u4'"), [{ role:'viewer' }]);
    assert.deepEqual(await rows("SELECT gw_crm_store_enrichment('p1','{}','complete',NULL,100,200,'now') AS changed"), [{ changed:true }]);
    assert.deepEqual(await rows("SELECT gw_crm_store_enrichment('p3','{}','complete',NULL,100,200,'now') AS changed"), [{ changed:false }]);
  }, writeRole);
  await asApp(c1, async () => {
    assert.deepEqual(await rows("UPDATE project_analysis SET arv=99 WHERE property_id='p1' RETURNING arv::int"), [{ arv:99 }]);
    assert.deepEqual(await rows("UPDATE project_cost_items SET unit_cost=99 WHERE property_id='p1' RETURNING id"), []);
    assert.deepEqual(await rows("SELECT count(*)::int AS n FROM gw_crm_enrichment_settings('p1')"), [{ n:0 }]);
  }, writeRole);
  for (const file of ['0004_clerk_workspace_bootstrap.sql', '0013_crm_organization_join.sql',
    '0014_crm_workspace_team.sql', '0015_crm_system_admin.sql']) {
    await p.exec(await readFile(`${root}/src/server/db/migrations/${file}`, 'utf8'));
  }
  await asApp(owner, async () => {
    assert.equal((await rows('SELECT count(*)::int AS total FROM gw_crm_workspace_team()'))[0].total, 3);
    await assert.rejects(() => rows("SELECT gw_crm_admin_snapshot('test-read-denied','now')"), { code: '42501' });
  }, writeRole);
  await asApp(owner, async () => {
    assert.deepEqual(await rows("SELECT gw_crm_set_project_creation('u1',true) AS changed"), [{ changed: true }]);
    assert.deepEqual(await rows("SELECT gw_crm_revoke_workspace_user('u1','test-remove','now') AS changed"), [{ changed: true }]);
    const members = await rows('SELECT user_id FROM gw_crm_workspace_team()');
    assert.equal(members.some(row => row.user_id === 'u1'), false);
  }, writeRole);
  await p.exec("UPDATE app_users SET is_system_admin=1 WHERE id='u4'");
  const system = { sub: 'clerk4', gw_uv: 1, gw_sa: true };
  await asApp(system, async () => {
    const result = await rows("SELECT gw_crm_admin_snapshot('test-read-allowed','now') AS overview");
    assert.equal(result[0].overview.spaces.length, 2);
    assert.deepEqual(await rows("SELECT gw_crm_admin_delete('task','t1',NULL,'test-admin-delete','now') AS changed"), [{ changed:true }]);
  }, writeRole);
  await asApp({ ...system, gw_uv: 2 }, async () => {
    await assert.rejects(() => rows("SELECT gw_crm_admin_snapshot('test-read-stale','now')"), { code: '42501' });
  }, writeRole);
  await p.exec(await readFile(`${root}/src/server/db/migrations/0016_crm_clerk_roles.sql`, 'utf8'));
  await asApp(owner, async () => {
    const result = await rows("SELECT role, member_version FROM gw_crm_change_workspace_role('u1','admin',true,'test-role','now')");
    assert.deepEqual(result, [{ role:'admin', member_version:2 }]);
  }, writeRole);
  await p.exec("UPDATE workspace_members SET role='admin', authz_version=2 WHERE id='m1'");
  await asApp(c1, async () => {
    assert.deepEqual(await rows("SELECT public.gw_active_workspace_id() AS workspace"), [{ workspace:null }]);
    assert.deepEqual(await rows("SELECT role, member_version FROM gw_crm_role_projection()"), [{ role:'admin', member_version:2 }]);
  }, writeRole);
  await asApp({ ...c1, org_id:'org2' }, async () => {
    assert.deepEqual(await rows("SELECT role FROM gw_crm_role_projection()"), []);
  }, writeRole);
  await p.exec(await readFile(`${root}/src/server/db/migrations/0017_crm_verified_profile.sql`, 'utf8'));
  await p.exec(await readFile(`${root}/src/server/db/migrations/0018_crm_workspace_display_name.sql`, 'utf8'));
  await p.exec(await readFile(`${root}/src/server/db/migrations/0019_crm_reinvited_member.sql`, 'utf8'));
  await p.exec(`
    UPDATE public.app_users SET email='clerk+fixture@accounts.groundwork.invalid' WHERE id='u1';
    UPDATE public.workspaces SET name='New workspace' WHERE id='w1';
    UPDATE public.workspace_members SET status='removed' WHERE id='m1';
    INSERT INTO public.audit_events(id,workspace_id,actor_user_id,action,subject_type,subject_id,created_at)
    VALUES('test-rejoin-removed','w1','u3','workspace.member_removed','user','u1','2026-12-18T00:00:00Z');
  `);
  await asApp(owner, async () => {
    assert.deepEqual(await rows("SELECT gw_crm_sync_workspace_name('Updated workspace') AS updated"), [{ updated:true }]);
    assert.deepEqual(await rows("SELECT name FROM workspaces WHERE id='w1'"), [{ name:'Updated workspace' }]);
  }, writeRole);
  await asApp(c1, async () => {
    const earlier = Date.parse('2026-12-17T00:00:00Z');
    const later = Date.parse('2026-12-19T00:00:00Z');
    assert.deepEqual((await p.query("SELECT gw_crm_restore_reinvited_member($1,'test-rejoin-early','now') AS restored", [earlier])).rows, [{ restored:false }]);
    assert.deepEqual((await p.query("SELECT gw_crm_restore_reinvited_member($1,'test-rejoin-late','now') AS restored", [later])).rows, [{ restored:true }]);
    assert.deepEqual(await rows("SELECT role, member_version FROM gw_crm_role_projection()"), [{ role:'member',member_version:3 }]);
    assert.deepEqual(await rows("SELECT public.gw_active_workspace_id() AS workspace"), [{ workspace:null }]);
  }, writeRole);
  console.log('PASS: all 19 tables RLS; tenant and project isolation; viewer denies child rows; sensitive columns and secrets denied; task mutations scoped to current grants');
} finally {await p.close();}
