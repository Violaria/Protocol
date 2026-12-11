import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import Ajv from 'ajv/dist/2020.js';

const schema = JSON.parse(readFileSync(new URL('../schema/protocol.json', import.meta.url)));
const ajv = new Ajv({ strict: false, validateFormats: false });
const validator = name => ajv.compile({ ...schema, $id: undefined, $ref: `#/$defs/${name}` });

test('full registered authority includes terminal interaction without rejecting owner credentials', () => {
  const scopes = JSON.parse(readFileSync(new URL('../registries/scopes.json', import.meta.url))).map(row => row.Scope);
  const valid = validator('PrincipalAccess');
  const grants = { Models: { Kind: 'All' }, Recipes: { Kind: 'All' }, Workspaces: { Kind: 'All' } };
  assert(scopes.includes('Jobs:Interact'));
  assert(valid({ Scopes: scopes, Grants: grants }));
  assert(!valid({ Scopes: [...scopes, 'Jobs:Interact'], Grants: grants }));
  assert(!valid({ Scopes: ['unknown:write'], Grants: grants }));
});

test('job interaction envelope has explicit sequence and closed fields', () => {
  const valid = validator('JobInteractionRequest');
  const request = { Sequence: '1', Operation: { Kind: 'Input', Data: 'YQ==' } };
  assert(valid(request));
  for (const sequence of ['0', '01', '-1', '1.2', '9'.repeat(20)]) assert(!valid({ ...request, Sequence: sequence }));
  assert(!valid({ ...request, extra: true }));
  assert(!valid({ Operation: request.Operation }));
});

test('terminal inputs cannot smuggle lifecycle operations or oversized bytes', () => {
  const valid = validator('TerminalInteraction');
  assert(valid({ Kind: 'Input', Data: 'YQ==' }));
  assert(valid({ Kind: 'Resize', Size: { Rows: 24, Columns: 80 } }));
  for (const value of [
    { Kind: 'Stop' }, { Kind: 'Read', After: '0' },
    { Kind: 'Input', Data: '%%%%' }, { Kind: 'Input', Data: 'YQ==', Sequence: '1' },
    { Kind: 'Resize', Size: { Rows: 0, Columns: 80 } },
    { Kind: 'Input', Data: 'A'.repeat(5465) },
  ]) assert(!valid(value));
});

test('interaction preview binds the execution and exact operation', () => {
  const valid = validator('ToolPreview');
  const value = { Kind: 'JobInteraction', Digest: 'a'.repeat(64), JobInteraction: {
    JobId: 'Job', BindingDigest: 'b'.repeat(64), Request: { Sequence: '1', Operation: { Kind: 'Input', Data: 'YQ==' } },
  } };
  assert(valid(value));
  assert(!valid({ ...value, JobInteraction: { ...value.JobInteraction, BindingDigest: '' } }));
});
