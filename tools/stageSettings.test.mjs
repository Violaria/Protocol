import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Features, HttpRoutes} from '../bindings/typescript/index.js';
const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
test('the stage settings have a read and a write route under the configuration scopes', () => {
  const routes = read('../http/routes.json').filter((route) => route[0] === '/api/v2/stage');
  assert.deepEqual(routes, [
    ['/api/v2/stage', 'get', 'stageSettings', null, 'StageSettings', 'configuration:read'],
    ['/api/v2/stage', 'post', 'publishStageSettings', 'StageSettingsUpdate', 'StageSettings', 'configuration:write'],
  ]);
  for (const route of routes) assert.ok(JSON.stringify(HttpRoutes).includes(JSON.stringify(route[2])));
});
test('every Host announces the stage settings', () => {
  const feature = read('../registries/features.json').filter((row) => row.feature === 'stageSettings');
  assert.deepEqual(feature, [{feature: 'stageSettings', when: 'always'}]);
  assert.ok(JSON.stringify(Features).includes('stageSettings'));
});
test('the stored settings and an update hold the same three settings', () => {
  const defs = read('../schema/protocol.json').$defs;
  const {version, ...stored} = defs.StageSettings.properties;
  const {expectedVersion, ...update} = defs.StageSettingsUpdate.properties;
  assert.deepEqual(stored, update);
  assert.deepEqual(version, expectedVersion);
  assert.deepEqual([stored.maxObjects.maximum, stored.emptyPercent.maximum, stored.without.maxItems], [2, 100, 256]);
});
