import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import Ajv from 'ajv/dist/2020.js';

const schema = JSON.parse(readFileSync(new URL('../schema/protocol.json', import.meta.url)));
const routes = JSON.parse(readFileSync(new URL('../http/routes.json', import.meta.url)));
const ajv = new Ajv({ strict: false, validateFormats: false });
const validator = name => ajv.compile({ ...schema, $id: undefined, $ref: `#/$defs/${name}` });

const view = {
  Id: 'w', WorkspaceId: 'Project', Name: 's-1a2b3c4d', Branch: 'armillary/s-1a2b3c4d',
  BaseCommit: '0123456789abcdef0123456789abcdef01234567', Path: '/srv/worktrees/project/s-1a2b3c4d',
  State: 'Ready', CreatedAt: '2026-12-05T00:00:00Z', UpdatedAt: '2026-12-05T00:00:00Z',
};

test('Session creation optionally asks for a named or Host-chosen worktree', () => {
  const create = validator('SessionCreate');
  const base = { Recipe: { Id: 'r', Revision: 1 }, WorkspaceId: 'Project' };
  assert(create(base));
  assert(create({ ...base, Worktree: {} }));
  assert(create({ ...base, Worktree: { Name: 'feature.x-1' } }));
  for (const worktree of [{ Name: '' }, { Name: 'Upper' }, { Name: 'a/b' }, { Name: '-x' }, { Name: 'x'.repeat(49) }, { Path: '/tmp' }]) {
    assert(!create({ ...base, Worktree: worktree }), JSON.stringify(worktree));
  }
  assert.deepEqual(schema.$defs.RecipeRunRequest.properties.Worktree, { $ref: '#/$defs/SessionWorktreeRequest' });
});

test('worktree views carry state, holder and known changes only', () => {
  const valid = validator('WorktreeView');
  assert(valid(view));
  assert(valid({ ...view, SessionId: 's', Changes: { Files: 2, Commits: 1 } }));
  for (const state of ['Creating', 'Removing', 'Removed', 'Failed']) assert(valid({ ...view, State: state }));
  for (const change of [
    { State: 'gone' }, { BaseCommit: 'HEAD' }, { Changes: { Files: -1, Commits: 0 } }, { Changes: { Files: 1 } }, { extra: true },
  ]) assert(!valid({ ...view, ...change }), JSON.stringify(change));
  const { Path: path, ...withoutPath } = view;
  assert(!valid(withoutPath));
});

test('removal discards only on request and lists are bounded', () => {
  assert(validator('WorktreeRemoveRequest')({}));
  assert(validator('WorktreeRemoveRequest')({ DiscardChanges: true }));
  assert(!validator('WorktreeRemoveRequest')({ DiscardChanges: 'yes' }));
  assert(validator('WorktreeRemoval')({ Worktree: { ...view, State: 'Removed' }, Discarded: { Files: 0, Commits: 3 } }));
  assert(!validator('WorktreeList')({ Items: Array(101).fill(view) }));
  const byOperation = Object.fromEntries(routes.map(route => [route[2], route]));
  assert.deepEqual(byOperation.ListWorktrees.slice(0, 2), ['/Api/V3/Workspaces/{WorkspaceId}/Worktrees', 'get']);
  assert.equal(byOperation.ListWorktrees[5], 'Sessions:Read');
  assert.deepEqual(byOperation.RemoveWorktree.slice(3), ['WorktreeRemoveRequest', 'WorktreeRemoval', 'Sessions:Write']);
});

test('Session views name the worktree and its branch', () => {
  const session = validator('SessionWorktree');
  assert(session({ Id: 'w', Name: 'n', Branch: 'armillary/n' }));
  assert(!session({ Id: 'w', Name: 'n' }));
});
