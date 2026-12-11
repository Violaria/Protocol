import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import Ajv from 'ajv/dist/2020.js';

const schema = JSON.parse(readFileSync(new URL('../schema/protocol.json', import.meta.url)));
const ajv = new Ajv({ strict: false, validateFormats: false });
const validator = name => ajv.compile({ ...schema, $id: undefined, $ref: `#/$defs/${name}` });

const attributes = { DisplayKey: 'Vector.Embed', Approval: { Kind: 'Never' }, Scope: 'Both', Capture: true, SelfRecorded: false };

test('tool attributes optionally state how a worker tool is isolated', () => {
  const valid = validator('ToolAttributes');
  assert(valid(attributes), JSON.stringify(valid.errors));
  for (const isolation of ['Sandbox', 'Process']) assert(valid({ ...attributes, Isolation: isolation }), isolation);
  for (const isolation of ['None', 'container', '', true]) assert(!valid({ ...attributes, Isolation: isolation }), String(isolation));
});
