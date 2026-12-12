import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPublicKey, verify } from 'node:crypto';
import { DeviceTransport, CurrentProtocolVersion } from '../bindings/typescript/index.js';
import { DeviceTransport as typed } from '../bindings/typescript/index.ts';

const vector = JSON.parse(readFileSync(new URL('../fixtures/deviceHello.json', import.meta.url)));
const record = Buffer.from(vector.Record, 'hex');

test('the independent DeviceHello record binds every field in order', () => {
  assert.deepEqual(DeviceTransport, typed);
  const expected = [
    DeviceTransport.ProofPurpose, DeviceTransport.Role, DeviceTransport.Alpn,
    CurrentProtocolVersion, DeviceTransport.KeyExchange, vector.Request.Challenge,
    Buffer.alloc(8), vector.Proof.Host.HostId, Buffer.alloc(8), Buffer.from(vector.Binding, 'hex'),
  ];
  let offset = 0;
  for (const field of expected) {
    const length = record.readUInt16BE(offset);
    offset += 2;
    assert.deepEqual(record.subarray(offset, offset + length), Buffer.from(field));
    offset += length;
  }
  assert.equal(offset, record.length);
});

for (const [algorithm, prefix] of [
  ['Ed25519', '302a300506032b6570032100'],
  ['MlDsa65', '308207b2300b0609608648016503040312038207a100'],
]) {
  const supportsMlDsa = Number(process.versions.node.split('.')[0]) >= 24 &&
    Number.parseFloat(process.versions.openssl) >= 3.5;
  test(`OpenSSL vector: ${algorithm} binds the current connection`, {
    skip: algorithm === 'MlDsa65' && !supportsMlDsa ? 'Requires Node 24 with OpenSSL 3.5' : false,
  }, () => {
    const key = createPublicKey({
      format: 'der', type: 'spki', key: Buffer.from(prefix + vector.PublicKeys[algorithm], 'hex'),
    });
    const signature = Buffer.from(vector.Proof[algorithm], 'hex');
    assert.equal(verify(null, record, key, signature), true);
    for (const index of [0, 3, 40, 53, 73, 99, 153, 168, record.length - 1]) {
      const changed = Buffer.from(record);
      changed[index] ^= 1;
      assert.equal(verify(null, changed, key, signature), false);
    }
    signature[0] ^= 1;
    assert.equal(verify(null, record, key, signature), false);
  });
}
