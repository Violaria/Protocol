import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import Ajv from 'ajv/dist/2020.js';

const schema = JSON.parse(readFileSync(new URL('../schema/protocol.json', import.meta.url)));
const routes = JSON.parse(readFileSync(new URL('../http/routes.json', import.meta.url)));
const ajv = new Ajv({ strict: false, validateFormats: false });
const validator = name => ajv.compile({ ...schema, $id: undefined, $ref: `#/$defs/${name}` });

const view = {
  id: 'w', workspaceId: 'project', name: 's-1a2b3c4d', branch: 'armillary/s-1a2b3c4d',
  baseCommit: '0123456789abcdef0123456789abcdef01234567', path: '/srv/worktrees/project/s-1a2b3c4d',
  state: 'ready', createdAt: '2026-12-05T00:00:00Z', updatedAt: '2026-12-05T00:00:00Z',
};

test('Session creation optionally asks for a named or Host-chosen worktree', () => {
  const create = validator('SessionCreate');
  const base = { recipe: { id: 'r', revision: 1 }, workspaceId: 'project' };
  assert(create(base));
  assert(create({ ...base, worktree: {} }));
  assert(create({ ...base, worktree: { name: 'feature.x-1' } }));
  for (const worktree of [{ name: '' }, { name: 'Upper' }, { name: 'a/b' }, { name: '-x' }, { name: 'x'.repeat(49) }, { path: '/tmp' }]) {
    assert(!create({ ...base, worktree }), JSON.stringify(worktree));
  }
  assert.deepEqual(schema.$defs.RecipeRunRequest.properties.worktree, { $ref: '#/$defs/SessionWorktreeRequest' });
});

test('worktree views carry state, holder and known changes only', () => {
  const valid = validator('WorktreeView');
  assert(valid(view));
  assert(valid({ ...view, sessionId: 's', changes: { files: 2, commits: 1 } }));
  for (const state of ['creating', 'removing', 'removed', 'failed']) assert(valid({ ...view, state }));
  for (const change of [
    { state: 'gone' }, { baseCommit: 'HEAD' }, { changes: { files: -1, commits: 0 } }, { changes: { files: 1 } }, { extra: true },
  ]) assert(!valid({ ...view, ...change }), JSON.stringify(change));
  const { path, ...withoutPath } = view;
  assert(!valid(withoutPath));
});

test('removal discards only on request and lists are bounded', () => {
  assert(validator('WorktreeRemoveRequest')({}));
  assert(validator('WorktreeRemoveRequest')({ discardChanges: true }));
  assert(!validator('WorktreeRemoveRequest')({ discardChanges: 'yes' }));
  assert(validator('WorktreeRemoval')({ worktree: { ...view, state: 'removed' }, discarded: { files: 0, commits: 3 } }));
  assert(!validator('WorktreeList')({ items: Array(101).fill(view) }));
  const byOperation = Object.fromEntries(routes.map(route => [route[2], route]));
  assert.deepEqual(byOperation.listWorktrees.slice(0, 2), ['/api/v2/workspaces/{workspaceId}/worktrees', 'get']);
  assert.equal(byOperation.listWorktrees[5], 'sessions:read');
  assert.deepEqual(byOperation.removeWorktree.slice(3), ['WorktreeRemoveRequest', 'WorktreeRemoval', 'sessions:write']);
});

test('Session views name the worktree and its branch', () => {
  const session = validator('SessionWorktree');
  assert(session({ id: 'w', name: 'n', branch: 'armillary/n' }));
  assert(!session({ id: 'w', name: 'n' }));
});
