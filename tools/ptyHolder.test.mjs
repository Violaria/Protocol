import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import Ajv from 'ajv/dist/2020.js';

const schema = JSON.parse(readFileSync(new URL('../schema/protocol.json', import.meta.url)));
const ajv = new Ajv({ strict: false, validateFormats: false });
const validate = ajv.compile({ ...schema, $id: undefined, $ref: '#/$defs/PtyRequest' });
const identity = { version: '1', instanceId: 'holder', sessionId: 'session', jobId: 'job', launchDigest: 'a'.repeat(64) };
const operations = [
  { kind: 'read', after: '0', waitMilliseconds: 1000 },
  { kind: 'input', sequence: '1', data: Buffer.from('星\n').toString('base64') },
  { kind: 'resize', sequence: '2', size: { rows: 24, columns: 80 } },
  { kind: 'cancel', sequence: '3' },
];

for (const operation of operations) {
  test(`PTY ${operation.kind} is typed and closed`, () => {
    assert.equal(validate({ identity, operation }), true, JSON.stringify(validate.errors));
    assert.equal(validate({ identity, operation, extra: true }), false);
    assert.equal(validate({ identity: { ...identity, extra: true }, operation }), false);
    assert.equal(validate({ identity, operation: { ...operation, extra: true } }), false);
  });
}

test('PTY rejects invalid versions, sequences, sizes, encodings and waits', () => {
  assert.equal(validate({ identity: { ...identity, version: '2' }, operation: operations[0] }), false);
  for (const operation of [
    { kind: 'read', after: '-1', waitMilliseconds: 0 },
    { kind: 'read', after: '0', waitMilliseconds: 1001 },
    { kind: 'input', sequence: '0', data: 'YQ==' },
    { kind: 'input', sequence: '01', data: 'YQ==' },
    { kind: 'input', sequence: '1', data: '%%%%' },
    { kind: 'input', sequence: '1', data: 'YQ=='.repeat(2000) },
    { kind: 'resize', sequence: '1', size: { rows: 0, columns: 80 } },
    { kind: 'resize', sequence: '1', size: { rows: 24, columns: 501 } },
    { kind: 'spawn', sequence: '1' },
  ]) assert.equal(validate({ identity, operation }), false, JSON.stringify(operation));
});

const spawn = ajv.compile({ ...schema, $id: undefined, $ref: '#/$defs/PtySpawnRequest' });
const spawnReply = ajv.compile({ ...schema, $id: undefined, $ref: '#/$defs/PtySpawnReply' });
const spawnRequest = { version: '1', holderSha256: 'b'.repeat(64), name: '0b2f-job_1', launch: { jobId: '0b2f-job_1' } };

test('PTY spawn request is closed and names one directory component', () => {
  assert.equal(spawn(spawnRequest), true, JSON.stringify(spawn.errors));
  assert.equal(spawn({ ...spawnRequest, extra: true }), false);
  for (const name of ['', '.', '..', 'a/b', '-job', 'a.b', 'x'.repeat(129)])
    assert.equal(spawn({ ...spawnRequest, name }), false, name);
  assert.equal(spawn({ ...spawnRequest, holderSha256: 'B'.repeat(64) }), false);
  assert.equal(spawn({ ...spawnRequest, version: '2' }), false);
  assert.equal(spawn({ ...spawnRequest, launch: [] }), false);
});

test('PTY spawn reply is ready or a coded error', () => {
  assert.equal(spawnReply({ kind: 'ready' }), true);
  assert.equal(spawnReply({ kind: 'error', code: 'pty.capacity' }), true);
  assert.equal(spawnReply({ kind: 'ready', extra: 1 }), false);
  assert.equal(spawnReply({ kind: 'view' }), false);
});
