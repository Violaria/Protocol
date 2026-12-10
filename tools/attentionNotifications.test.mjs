// The notification cases are well-formed: every event is a valid AttentionEvent and each expected seen cursor is the
// item's Session sequence.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import Ajv from 'ajv/dist/2020.js';

const schema = JSON.parse(readFileSync(new URL('../schema/protocol.json', import.meta.url)));
const { cases } = JSON.parse(readFileSync(new URL('../fixtures/attentionNotifications.json', import.meta.url)));
const validate = new Ajv({ strict: false, validateFormats: false }).compile({
  ...schema,
  $id: undefined,
  $ref: '#/$defs/AttentionEvent',
});
for (const entry of cases) {
  test(`notification case: ${entry.name}`, () => {
    assert(validate(entry.event), JSON.stringify(validate.errors));
    assert.equal(typeof entry.expected.notify, 'boolean');
    if (entry.expected.markSeen !== null) assert.equal(entry.expected.markSeen, entry.event.item.sessionSequence);
  });
}
