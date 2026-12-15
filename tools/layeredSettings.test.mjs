import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import Ajv from 'ajv/dist/2020.js';
import { ConfigurationKinds, Features } from '../bindings/typescript/index.js';

const schema = JSON.parse(readFileSync(new URL('../schema/protocol.json', import.meta.url)));
const valid = new Ajv({strict:false}).compile({...schema, $ref:'#/$defs/SettingsLayer'});
test('settings kinds share a closed document and may only restrict tools', () => {
  for (const name of ['Global', 'User', 'Workspace']) {
    assert.equal(new Map(ConfigurationKinds).get(name + 'Settings'), 'SettingsLayer');
  }
  assert.equal(new Map(Features).get('LayeredSettings'), 'Always');
  const base = {Id:'Global', Revision:1};
  assert.ok(valid({...base, Without:{Skills:['*']}, CapabilityBindings:{draw:{Id:'Image'}},
    Permissions:{DeniedTools:['Exec'], RequireApproval:['Write']}}));
  for (const bad of [{Model:'Other'}, {Permissions:{AllowedTools:['Exec']}}, {Without:{Skills:['**']}},
    {SkillBindings:{run:{Id:'Run',Revision:1}}}, {Budget:{}}]) assert.ok(!valid({...base,...bad}));
});
