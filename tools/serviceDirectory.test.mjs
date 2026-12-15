import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import Ajv from 'ajv/dist/2020.js';

const schema = JSON.parse(readFileSync(new URL('../schema/protocol.json', import.meta.url)));
const routes = JSON.parse(readFileSync(new URL('../http/routes.json', import.meta.url)));
const validate = new Ajv({ strict: false, validateFormats: false }).compile({
  ...schema,
  $id: undefined,
  $ref: '#/$defs/ServiceDirectory',
});

test('service directory separates roles and discloses only connection identities', () => {
  const empty = { Drivers: [], Items: [] };
  const item = { Id: 'mail', Revision: 1, Driver: 'JMAP', DisplayName: 'Work' };
  const directory = {
    LanguageModels: empty, SpecializedInference: empty, KnowledgeSources: empty,
    MailAccounts: { Drivers: ['JMAP'], Items: [item] },
  };
  assert.ok(validate(directory), JSON.stringify(validate.errors));
  for (const name of ['Endpoint', 'SecretRef', 'ModelDefaults', 'Parameters']) {
    assert.equal(validate({ ...directory, MailAccounts: { Drivers: ['JMAP'], Items: [{ ...item, [name]: 'private' }] } }), false);
  }
  assert.equal(validate({ Items: [item] }), false);
  assert.deepEqual(routes.find((route) => route[2] === 'ListServices'),
    ['/Api/V3/Services', 'get', 'ListServices', null, 'ServiceDirectory', 'Configuration:Read']);
});
