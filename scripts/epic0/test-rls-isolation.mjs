import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { PGlite } = require('@electric-sql/pglite');
const p = await PGlite.create('memory://');
const root = fileURLToPath(new URL('../..', import.meta.url));
const t = '2026-12-18T00:00:00Z';
async function rows(sql) { return (await p.query(sql)).rows; }
async function asApp(claims, fn) {
  await p.exec('BEGIN; SET LOCAL ROLE groundwork_app;');
  try {
    for (const [key,value] of Object.entries(claims)) await p.query('SELECT set_config($1, $2, true)', [`request.jwt.claim.${key}`, String(value)]);
    await fn();
  } finally { await p.exec('ROLLBACK;'); }
}
try {
  for (const f of ['0000_empty_tomorrow_man.sql','0001_whole_marvel_boy.sql']) await p.exec(await readFile(`${root}/drizzle-postgres/${f}`, 'utf8'));
  await p.exec(await readFile(`${root}/drizzle-postgres/0002_groundwork_rls.sql`, 'utf8'));
  await p.exec(await readFile(`${root}/drizzle-postgres/0003_project_read_permissions.sql`, 'utf8'));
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
    try {await p.exec(`DELETE FROM properties WHERE id='p1'`);} catch(e) { denied=true; }
    assert.equal(denied,true,'app role cannot mutate');
  });
  console.log('PASS: all 19 tables RLS; tenant and project isolation; viewer denies child rows; sensitive columns and secrets denied; writes denied');
} finally {await p.close();}
