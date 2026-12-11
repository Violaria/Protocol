import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Features, HttpRoutes} from '../bindings/typescript/index.js';
const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
test('the stage settings have a read and a write route under the configuration scopes', () => {
  const routes = read('../http/routes.json').filter((route) => route[0] === '/Api/V3/Stage');
  assert.deepEqual(routes, [
    ['/Api/V3/Stage', 'get', 'StageSettings', null, 'StageSettings', 'Configuration:Read'],
    ['/Api/V3/Stage', 'post', 'PublishStageSettings', 'StageSettingsUpdate', 'StageSettings', 'Configuration:Write'],
  ]);
  for (const route of routes) assert.ok(JSON.stringify(HttpRoutes).includes(JSON.stringify(route[2])));
});
test('every Host announces the stage settings', () => {
  const feature = read('../registries/features.json').filter((row) => row.Feature === 'StageSettings');
  assert.deepEqual(feature, [{Feature: 'StageSettings', When: 'Always'}]);
  assert.ok(JSON.stringify(Features).includes('StageSettings'));
});
test('the stored settings and an update hold the same three settings', () => {
  const defs = read('../schema/protocol.json').$defs;
  const {Version: version, ...stored} = defs.StageSettings.properties;
  const {ExpectedVersion: expectedVersion, ...update} = defs.StageSettingsUpdate.properties;
  assert.deepEqual(stored, update);
  assert.deepEqual(version, expectedVersion);
  assert.deepEqual([stored.MaxObjects.maximum, stored.EmptyPercent.maximum, stored.Without.maxItems], [2, 100, 256]);
});
