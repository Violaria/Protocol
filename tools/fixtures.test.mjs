import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import Ajv from 'ajv/dist/2020.js';

const schema = JSON.parse(readFileSync(new URL('../schema/protocol.json', import.meta.url)));
const fixtures = JSON.parse(readFileSync(new URL('../fixtures/wire.json', import.meta.url)));
const ajv = new Ajv({ strict: false, validateFormats: false });
for (const fixture of fixtures) {
  test(fixture.name, () => {
    const validate = ajv.compile({ ...schema, $id: undefined, $ref: `#/$defs/${fixture.type}` });
    assert.equal(validate(fixture.value), fixture.valid, JSON.stringify(validate.errors));
  });
}
