import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import Ajv from 'ajv/dist/2020.js';

const schema = JSON.parse(readFileSync(new URL('../schema/protocol.json', import.meta.url)));
const ajv = new Ajv({ strict: false, validateFormats: false });
const validator = name => ajv.compile({ ...schema, $id: undefined, $ref: `#/$defs/${name}` });

test('full registered authority includes terminal interaction without rejecting owner credentials', () => {
  const scopes = JSON.parse(readFileSync(new URL('../registries/scopes.json', import.meta.url))).map(row => row.scope);
  const valid = validator('PrincipalAccess');
  const grants = { models: { kind: 'all' }, recipes: { kind: 'all' }, workspaces: { kind: 'all' } };
  assert(scopes.includes('jobs:interact'));
  assert(valid({ scopes, grants }));
  assert(!valid({ scopes: [...scopes, 'jobs:interact'], grants }));
  assert(!valid({ scopes: ['unknown:write'], grants }));
});

test('job interaction envelope has explicit sequence and closed fields', () => {
  const valid = validator('JobInteractionRequest');
  const request = { sequence: '1', operation: { kind: 'input', data: 'YQ==' } };
  assert(valid(request));
  for (const sequence of ['0', '01', '-1', '1.2', '9'.repeat(20)]) assert(!valid({ ...request, sequence }));
  assert(!valid({ ...request, extra: true }));
  assert(!valid({ operation: request.operation }));
});

test('terminal inputs cannot smuggle lifecycle operations or oversized bytes', () => {
  const valid = validator('TerminalInteraction');
  assert(valid({ kind: 'input', data: 'YQ==' }));
  assert(valid({ kind: 'resize', size: { rows: 24, columns: 80 } }));
  for (const value of [
    { kind: 'stop' }, { kind: 'read', after: '0' },
    { kind: 'input', data: '%%%%' }, { kind: 'input', data: 'YQ==', sequence: '1' },
    { kind: 'resize', size: { rows: 0, columns: 80 } },
    { kind: 'input', data: 'A'.repeat(5465) },
  ]) assert(!valid(value));
});

test('interaction preview binds the execution and exact operation', () => {
  const valid = validator('ToolPreview');
  const value = { kind: 'jobInteraction', digest: 'a'.repeat(64), jobInteraction: {
    jobId: 'job', bindingDigest: 'b'.repeat(64), request: { sequence: '1', operation: { kind: 'input', data: 'YQ==' } },
  } };
  assert(valid(value));
  assert(!valid({ ...value, jobInteraction: { ...value.jobInteraction, bindingDigest: '' } }));
});
