import test from 'node:test';
import assert from 'node:assert/strict';
import {ClassifyFault} from '../bindings/typescript/index.js';

test('camelCase absence codes preserve not-found authorization responses',()=>{
  for(const code of ['job.notFound','model.selectionNotFound','memory.operationNotFound']) assert.equal(ClassifyFault(code),'notFound');
  assert.equal(ClassifyFault('model.transport'),'upstream');
  assert.equal(ClassifyFault('workflow.budget'),'limit');
});

test('a platform the Host cannot use is unsupported',()=>{
  for(const code of ['platform.unsupported','platform.sandbox']) assert.equal(ClassifyFault(code),'unsupported');
});
