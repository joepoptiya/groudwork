import assert from 'node:assert/strict';
import { parseWorkspaceClaims } from '../../lib/epic0-claim-shape.ts';
const valid={sub:'user_test',org_id:'org_test',gw_wid:'workspace_test',gw_wr:'member',gw_uv:1,gw_mv:1};
assert.deepEqual(parseWorkspaceClaims(valid),valid);
for (const changed of [{org_id:undefined},{gw_wid:''},{gw_wr:'system_admin'},{gw_uv:'1'},{gw_mv:0},{sub:null}]) {
  assert.equal(parseWorkspaceClaims({...valid,...changed}),null);
}
console.log('Staging claim shape checks passed. JWT authenticity is checked by Clerk before this parser is used.');
