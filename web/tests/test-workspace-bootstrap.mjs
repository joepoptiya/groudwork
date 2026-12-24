import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { PGlite } = require('@electric-sql/pglite');
const db = await PGlite.create('memory://');
const root = fileURLToPath(new URL('..', import.meta.url));

async function rows(query, params = []) { return (await db.query(query, params)).rows; }
async function asRuntime(claims, test) {
  await db.exec('BEGIN; SET LOCAL ROLE groundwork_app;');
  try {
    for (const [key, value] of Object.entries(claims))
      await db.query('SELECT set_config($1, $2, true)', [`request.jwt.claim.${key}`, String(value)]);
    await test();
    await db.exec('COMMIT;');
  } catch (error) {
    await db.exec('ROLLBACK;');
    throw error;
  }
}

try {
  for (const name of ['0000_empty_tomorrow_man.sql', '0001_whole_marvel_boy.sql',
    '0002_groundwork_rls.sql', '0003_project_read_permissions.sql',
    '0004_clerk_workspace_bootstrap.sql'])
    await db.exec(await readFile(`${root}/src/server/db/migrations/${name}`, 'utf8'));

  const owner = { sub: 'user_new', org_id: 'org_new', gw_wid: 'org_new',
    gw_wr: 'owner', gw_uv: 1, gw_mv: 1 };
  await asRuntime({}, async () => {
    assert.equal((await rows("SELECT public.gw_bootstrap_clerk_workspace('Rejected') AS created"))[0].created, false);
  });
  await asRuntime({ ...owner, gw_wr: 'member' }, async () => {
    assert.equal((await rows("SELECT public.gw_bootstrap_clerk_workspace('Rejected') AS created"))[0].created, false);
  });
  await asRuntime(owner, async () => {
    assert.equal((await rows("SELECT public.gw_bootstrap_clerk_workspace('New workspace') AS created"))[0].created, true);
    assert.equal((await rows('SELECT count(*)::int AS n FROM workspaces'))[0].n, 1);
    assert.equal((await rows('SELECT count(*)::int AS n FROM workspace_members'))[0].n, 1);
    assert.equal((await rows('SELECT count(*)::int AS n FROM properties'))[0].n, 0);
  });
  await asRuntime(owner, async () => {
    let denied = false;
    try { await db.exec("INSERT INTO workspaces(id,name,created_at) VALUES ('rogue','Rogue','now')"); }
    catch { denied = true; }
    assert.equal(denied, true, 'runtime role still cannot insert directly');
  });
  await asRuntime(owner, async () => {
    assert.equal((await rows("SELECT public.gw_bootstrap_clerk_workspace('Another name') AS created"))[0].created, false);
    assert.equal((await rows('SELECT name FROM workspaces'))[0].name, 'New workspace');
  });
  await asRuntime({ ...owner, sub: 'user_removed' }, async () => {
    assert.equal((await rows("SELECT public.gw_bootstrap_clerk_workspace('Takeover') AS created"))[0].created, false);
    assert.equal((await rows('SELECT count(*)::int AS n FROM workspace_members'))[0].n, 0);
  });
  console.log('PASS: new organization opens an empty workspace; repeat and unauthorized bootstrap do not grant access.');
} finally {
  await db.close();
}
