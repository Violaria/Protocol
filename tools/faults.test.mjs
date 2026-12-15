import test from 'node:test';
import assert from 'node:assert/strict';
import {ClassifyFault} from '../bindings/typescript/index.js';

test('absence codes preserve not-found authorization responses',()=>{
  for(const code of ['Job.NotFound','Model.SelectionNotFound','Memory.OperationNotFound']) assert.equal(ClassifyFault(code),'NotFound');
  assert.equal(ClassifyFault('Model.Transport'),'Upstream');
  assert.equal(ClassifyFault('Workflow.Budget'),'Limit');
});

test('a platform the Host cannot use is unsupported',()=>{
  for(const code of ['Platform.Unsupported','Platform.Sandbox']) assert.equal(ClassifyFault(code),'Unsupported');
});

test('local gateway admission has its own throttling fault',()=>{
  assert.equal(ClassifyFault('Gateway.RateLimited'),'RateLimited');
});
