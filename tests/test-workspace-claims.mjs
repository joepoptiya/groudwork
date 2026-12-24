import assert from 'node:assert/strict';
import { parseWorkspaceClaims, parseBootstrapClaims } from '../src/server/auth/workspace-claims.ts';
const valid={sub:'user_test',org_id:'org_test',gw_wid:'workspace_test',gw_wr:'member',gw_uv:1,gw_mv:1};
assert.deepEqual(parseWorkspaceClaims(valid),valid);
for (const changed of [{org_id:undefined},{gw_wid:''},{gw_wr:'system_admin'},{gw_uv:'1'},{gw_mv:0},{sub:null}]) {
  assert.equal(parseWorkspaceClaims({...valid,...changed}),null);
}
const bootstrap={sub:'user_test',org_id:'org_test',org_role:'org:admin',sid:'sess_test',gw_wid:'',gw_wr:'',gw_uv:'',gw_mv:''};
assert.deepEqual(parseBootstrapClaims(bootstrap),{sub:'user_test',org_id:'org_test',gw_wid:'org_test',gw_wr:'owner',gw_uv:1,gw_mv:1});
assert.deepEqual(parseBootstrapClaims({...bootstrap,gw_wr:'unprovisioned'}),{sub:'user_test',org_id:'org_test',gw_wid:'org_test',gw_wr:'owner',gw_uv:1,gw_mv:1});
assert.equal(parseBootstrapClaims({...bootstrap,org_role:'org:unknown'}),null);
const compact={sub:'user_test',o:{id:'org_test',rol:'org:admin'}};
assert.deepEqual(parseBootstrapClaims(compact),{sub:'user_test',org_id:'org_test',gw_wid:'org_test',gw_wr:'owner',gw_uv:1,gw_mv:1});
assert.deepEqual(parseBootstrapClaims({sub:'user_test',o:{id:'org_test',rol:'admin'}}),
  {sub:'user_test',org_id:'org_test',gw_wid:'org_test',gw_wr:'owner',gw_uv:1,gw_mv:1});
assert.deepEqual(parseBootstrapClaims({sub:'user_test',o:{id:'org_test',rol:'member'}}),
  {sub:'user_test',org_id:'org_test',gw_wid:'org_test',gw_wr:'member',gw_uv:1,gw_mv:1});
assert.deepEqual(parseWorkspaceClaims({...compact,gw_wid:'workspace_test',gw_wr:'owner',gw_uv:2,gw_mv:3}),
  {sub:'user_test',org_id:'org_test',gw_wid:'workspace_test',gw_wr:'owner',gw_uv:2,gw_mv:3});
assert.equal(parseBootstrapClaims({...compact,o:{id:'org_test'}}),null);
console.log('Workspace claim shape and initial organization bootstrap checks passed. JWT authenticity is checked by Clerk first.');
