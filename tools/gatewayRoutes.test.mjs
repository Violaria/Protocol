import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GATEWAY_OPERATIONS as runtime} from '../bindings/typescript/index.js';
import {GATEWAY_OPERATIONS as typescript} from '../bindings/typescript/index.ts';
test('gateway operation manifests agree with the authenticated HTTP contract',()=>{
 const routes=JSON.parse(readFileSync(new URL('../http/routes.json',import.meta.url)))
  .filter(r=>r[0].startsWith('/api/v2/gateway/'))
  .map(([path,method,operation,request,response])=>{
   assert.equal(method,'post');
   return [path.slice("/api/v2/gateway/".length),request,response,operation];
  });
 assert.deepEqual(runtime,routes); assert.deepEqual(typescript,routes);
 assert.equal(routes.length,13);
 assert.ok(routes.every(r=>!r[0].includes('dispatch')&&!r[0].includes('settle')));
});
