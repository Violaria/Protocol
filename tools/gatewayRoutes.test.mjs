import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GatewayOperations as runtime} from '../bindings/typescript/index.js';
import {GatewayOperations as typescript} from '../bindings/typescript/index.ts';
test('gateway operation manifests agree with the authenticated HTTP contract',()=>{
 const routes=JSON.parse(readFileSync(new URL('../http/routes.json',import.meta.url)))
  .filter(r=>r[0].startsWith('/Api/V3/Gateway/'))
  .map(([path,method,operation,request,response,scope])=>{
   assert.equal(method,'post');
   if (path.includes('/Billing/')) assert.equal(scope, /Publish|Reestimate|Subscribe/.test(path)?'Configuration:Write':'Gateway:Read');
   if (path.endsWith("/Rates/List")) assert.equal(scope,"Gateway:Read");
   if (path.includes('/PriceBooks/')) assert.equal(scope, 'Gateway:Read');
   return [path.slice("/Api/V3/Gateway/".length),request,response,operation];
  });
 assert.deepEqual(runtime,routes); assert.deepEqual(typescript,routes);
 assert.equal(routes.length,23);
 assert.ok(routes.every(r=>!r[0].includes('dispatch')&&!r[0].includes('settle')));
});
