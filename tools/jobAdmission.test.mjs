import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import Ajv from 'ajv/dist/2020.js';

const schema = JSON.parse(readFileSync(new URL('../schema/protocol.json', import.meta.url)));
const ajv = new Ajv({ strict: false, validateFormats: false });
const validator = name => ajv.compile({ ...schema, $id: undefined, $ref: `#/$defs/${name}` });

const summary = {
  id: 'job', sessionId: 's', runId: 'r', callId: 'c', kind: 'exec', state: 'queued',
  createdAt: '2026-12-04T00:00:00Z', updatedAt: '2026-12-04T00:00:00Z',
  outputCursor: '0', outputTruncated: false, cancelRequested: false,
};

test('a summary without an admission reason stays valid', () => {
  assert(validator('JobSummary')(summary));
});

test('admission names a closed reason, its start and an optional holder', () => {
  const valid = validator('JobSummary');
  for (const waitingFor of ['workspace', 'sessionQuota', 'principalQuota', 'hostCapacity']) {
    assert(valid({ ...summary, admission: { waitingFor, since: '2026-12-04T00:00:01Z' } }));
  }
  for (const holder of ['otherSession', 'run', 'external']) {
    assert(valid({ ...summary, admission: { waitingFor: 'workspace', since: 't', holder } }));
  }
  assert(valid({ ...summary, admission: { waitingFor: 'workspace', since: 't', holder: 'job', holderJobId: 'other' } }));
  for (const admission of [
    { waitingFor: 'gpu', since: 't' },
    { waitingFor: 'workspace' },
    { waitingFor: 'workspace', since: '' },
    { waitingFor: 'workspace', since: 't', holder: 'session' },
    { waitingFor: 'workspace', since: 't', holderJobId: 'other' },
    { waitingFor: 'workspace', since: 't', holder: 'job', holderSessionId: 's2' },
  ]) assert(!valid({ ...summary, admission }), JSON.stringify(admission));
});
