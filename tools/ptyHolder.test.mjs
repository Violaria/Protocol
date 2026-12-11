import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import Ajv from 'ajv/dist/2020.js';

const schema = JSON.parse(readFileSync(new URL('../schema/protocol.json', import.meta.url)));
const ajv = new Ajv({ strict: false, validateFormats: false });
const validate = ajv.compile({ ...schema, $id: undefined, $ref: '#/$defs/PtyRequest' });
const identity = { Version: '1', InstanceId: 'holder', SessionId: 'Session', JobId: 'Job', LaunchDigest: 'a'.repeat(64) };
const operations = [
  { Kind: 'Read', After: '0', WaitMilliseconds: 1000 },
  { Kind: 'Input', Sequence: '1', Data: Buffer.from('星\n').toString('base64') },
  { Kind: 'Resize', Sequence: '2', Size: { Rows: 24, Columns: 80 } },
  { Kind: 'Cancel', Sequence: '3' },
];

for (const operation of operations) {
  test(`PTY ${operation.Kind} is typed and closed`, () => {
    assert.equal(validate({ Identity: identity, Operation: operation }), true, JSON.stringify(validate.errors));
    assert.equal(validate({ Identity: identity, Operation: operation, extra: true }), false);
    assert.equal(validate({ Identity: { ...identity, extra: true }, Operation: operation }), false);
    assert.equal(validate({ Identity: identity, Operation: { ...operation, extra: true } }), false);
  });
}

test('PTY rejects invalid versions, sequences, sizes, encodings and waits', () => {
  assert.equal(validate({ Identity: { ...identity, Version: '2' }, Operation: operations[0] }), false);
  for (const operation of [
    { Kind: 'Read', After: '-1', WaitMilliseconds: 0 },
    { Kind: 'Read', After: '0', WaitMilliseconds: 1001 },
    { Kind: 'Input', Sequence: '0', Data: 'YQ==' },
    { Kind: 'Input', Sequence: '01', Data: 'YQ==' },
    { Kind: 'Input', Sequence: '1', Data: '%%%%' },
    { Kind: 'Input', Sequence: '1', Data: 'YQ=='.repeat(2000) },
    { Kind: 'Resize', Sequence: '1', Size: { Rows: 0, Columns: 80 } },
    { Kind: 'Resize', Sequence: '1', Size: { Rows: 24, Columns: 501 } },
    { Kind: 'spawn', Sequence: '1' },
  ]) assert.equal(validate({ Identity: identity, Operation: operation }), false, JSON.stringify(operation));
});

const spawn = ajv.compile({ ...schema, $id: undefined, $ref: '#/$defs/PtySpawnRequest' });
const spawnReply = ajv.compile({ ...schema, $id: undefined, $ref: '#/$defs/PtySpawnReply' });
const spawnRequest = { Version: '1', HolderSha256: 'b'.repeat(64), Name: '0b2f-job_1', Launch: { JobId: '0b2f-job_1' } };

test('PTY spawn request is closed and names one directory component', () => {
  assert.equal(spawn(spawnRequest), true, JSON.stringify(spawn.errors));
  assert.equal(spawn({ ...spawnRequest, extra: true }), false);
  for (const name of ['', '.', '..', 'a/b', '-job', 'a.b', 'x'.repeat(129)])
    assert.equal(spawn({ ...spawnRequest, Name: name }), false, name);
  assert.equal(spawn({ ...spawnRequest, HolderSha256: 'B'.repeat(64) }), false);
  assert.equal(spawn({ ...spawnRequest, Version: '2' }), false);
  assert.equal(spawn({ ...spawnRequest, Launch: [] }), false);
});

test('PTY spawn reply is ready or a coded error', () => {
  assert.equal(spawnReply({ Kind: 'Ready' }), true);
  assert.equal(spawnReply({ Kind: 'Error', Code: 'Pty.Capacity' }), true);
  assert.equal(spawnReply({ Kind: 'Ready', extra: 1 }), false);
  assert.equal(spawnReply({ Kind: 'View' }), false);
});
