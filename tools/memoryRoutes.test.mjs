import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MEMORY_OPERATIONS as runtime} from '../bindings/typescript/index.js';
import {MEMORY_OPERATIONS as typescript} from '../bindings/typescript/index.ts';
test('JavaScript runtime and TypeScript memory operation manifests match the HTTP contracts',()=>{
 const routes=JSON.parse(readFileSync(new URL('../http/routes.json',import.meta.url))).filter(r=>r[0].startsWith('/api/v2/memory/')).map(([path,_method,operation,request,response])=>[path.slice('/api/v2/memory/'.length),request,response,operation]);
 assert.deepEqual(runtime,routes);assert.deepEqual(typescript,routes);assert.equal(routes.length,27);
});
