import test from 'node:test';
import assert from 'node:assert/strict';
import {faultClass} from '../bindings/typescript/index.js';

test('camelCase absence codes preserve not-found authorization responses',()=>{
  for(const code of ['job.notFound','model.selectionNotFound','memory.operationNotFound']) assert.equal(faultClass(code),'notFound');
  assert.equal(faultClass('model.transport'),'upstream');
  assert.equal(faultClass('workflow.budget'),'limit');
});

test('a platform the Host cannot use is unsupported',()=>{
  for(const code of ['platform.unsupported','platform.sandbox']) assert.equal(faultClass(code),'unsupported');
});
