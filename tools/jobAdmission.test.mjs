import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import Ajv from 'ajv/dist/2020.js';

const schema = JSON.parse(readFileSync(new URL('../schema/protocol.json', import.meta.url)));
const ajv = new Ajv({ strict: false, validateFormats: false });
const validator = name => ajv.compile({ ...schema, $id: undefined, $ref: `#/$defs/${name}` });

const summary = {
  Id: 'Job', SessionId: 's', RunId: 'r', CallId: 'c', Kind: 'exec', State: 'Queued',
  CreatedAt: '2026-12-04T00:00:00Z', UpdatedAt: '2026-12-04T00:00:00Z',
  OutputCursor: '0', OutputTruncated: false, CancelRequested: false,
};

test('a summary without an admission reason stays valid', () => {
  assert(validator('JobSummary')(summary));
});

test('admission names a closed reason, its start and an optional holder', () => {
  const valid = validator('JobSummary');
  for (const waitingFor of ['Workspace', 'SessionQuota', 'PrincipalQuota', 'HostCapacity']) {
    assert(valid({ ...summary, Admission: { WaitingFor: waitingFor, Since: '2026-12-04T00:00:01Z' } }));
  }
  for (const holder of ['OtherSession', 'Run', 'External']) {
    assert(valid({ ...summary, Admission: { WaitingFor: 'Workspace', Since: 't', Holder: holder } }));
  }
  assert(valid({ ...summary, Admission: { WaitingFor: 'Workspace', Since: 't', Holder: 'Job', HolderJobId: 'other' } }));
  for (const admission of [
    { WaitingFor: 'gpu', Since: 't' },
    { WaitingFor: 'Workspace' },
    { WaitingFor: 'Workspace', Since: '' },
    { WaitingFor: 'Workspace', Since: 't', Holder: 'Session' },
    { WaitingFor: 'Workspace', Since: 't', HolderJobId: 'other' },
    { WaitingFor: 'Workspace', Since: 't', Holder: 'Job', holderSessionId: 's2' },
  ]) assert(!valid({ ...summary, Admission: admission }), JSON.stringify(admission));
});
