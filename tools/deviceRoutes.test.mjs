import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DeviceRoutes, HttpRoutes, ProtocolLimits, ProtocolFaults } from '../bindings/typescript/index.js';
import { DeviceRoutes as typed } from '../bindings/typescript/index.ts';

const read = (name) => JSON.parse(readFileSync(new URL('../http/' + name, import.meta.url)));
const manifest = read('routes.json');
const api = read('openapi.json');
const expected = {
  JoinDevice: 'Pairing',
  RenewDeviceLease: 'Member', OpenFolder: 'Member', DeviceCalls: 'Member', ReplyDeviceCall: 'Member',
  TransferProgress: 'Participant', ReportTransfer: 'Participant', BridgeTransfer: 'Participant',
  UploadTransferChunk: 'Source', DownloadTransferChunk: 'Destination', AcknowledgeTransferChunk: 'Destination',
  DeviceHello: 'Hello', OpenDeviceCarrier: 'Carrier',
};

test('only the reviewed operations reach a device listener', () => {
  assert.deepEqual(typed, DeviceRoutes);
  assert.deepEqual(Object.fromEntries(DeviceRoutes.map(r => [r.Http[2], r.Caller])), expected);
  assert.equal(DeviceRoutes.length, Object.keys(expected).length);
  for (const [path, method, op] of manifest) {
    const devices = DeviceRoutes.filter(r => r.Http[0] === path && r.Http[1] === method);
    assert.equal(devices.length, Object.hasOwn(expected, op) ? 1 : 0, op);
    assert.equal(HttpRoutes.some(r => r[2] === op), !['OpenDeviceCarrier', 'DeviceHello'].includes(op), op);
  }
});

test('request limits, success codes and all fault statuses are preserved', () => {
  for (const { Http: [path, method, op, body], Caller, Success, RequestBytes, Exclusive } of DeviceRoutes) {
    const entry = api.paths[path][method];
    const policy = entry['x-device-endpoint'];
    assert.equal(policy.Caller, Caller);
    assert.equal(policy.Exclusive, Exclusive);
    assert.equal(policy.RequestBytes, RequestBytes);
    const special = { DeviceHello: 512, ReplyDeviceCall: 4 << 20, UploadTransferChunk: 8 << 20 };
    assert.equal(RequestBytes, special[op] ?? (body ? ProtocolLimits.RequestBytes : 0));
    assert.equal(Success, ['OpenDeviceCarrier', 'BridgeTransfer'].includes(op) ? 101 : 200);
    assert.ok(entry.responses[Success]);
    for (const { Status } of ProtocolFaults.Classes) assert.ok(entry.responses[Status]);
    if (Exclusive) assert.deepEqual(entry.security, []);
  }
});

test('live connection evidence belongs only to management', () => {
  const row = HttpRoutes.find((entry) => entry[2] === 'ListDeviceConnections');
  assert.deepEqual(row.slice(0, 6), ['/Api/V3/DeviceConnections', 'get', 'ListDeviceConnections', null, 'DeviceConnections', 'Sessions:Read']);
  assert.ok(!DeviceRoutes.some((entry) => entry.Http[2] === 'ListDeviceConnections'));
});
