import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CompatibilityRoutes, HttpRoutes} from '../bindings/typescript/index.js';

test('OpenAI operations use bearer grants without the native version header', () => {
  const api = JSON.parse(readFileSync(new URL('../http/openapi.json', import.meta.url)));
  assert.deepEqual(CompatibilityRoutes.map(row => row[0]), ['/v1/models', '/v1/chat/completions']);
  assert.ok(HttpRoutes.every(([path]) => path.startsWith('/Api/V3/')));
  for (const [path, method, id, scope] of CompatibilityRoutes) {
    const op = api.paths[path][method];
    assert.equal(op.operationId, id);
    assert.equal(op['x-armillary-compatibility'], 'openai');
    assert.deepEqual(op.security, [{bearer:[scope]}]);
    assert.equal(op.parameters, undefined);
  }
  const schemas = api.components.schemas;
  assert.deepEqual(schemas.CompatControls.properties.controls, schemas.ModelCallRequest.properties.Controls);
  assert.ok(schemas.CompatCall.required.includes('ProviderTools'));
});
