import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('family roots contain exactly the editable fields of an AgentRecipe', () => {
  const { AgentRecipe, RecipeRoot } = JSON.parse(readFileSync(new URL('../schema/protocol.json', import.meta.url))).$defs;
  // ProjectFiles is what the settings levels resolve to, written when a Session is frozen.
  const { Id: id, Revision: revision, ProjectFiles: resolved, ...fields } = AgentRecipe.properties;
  assert.deepEqual(RecipeRoot.properties, fields);
  assert.deepEqual(RecipeRoot.required, AgentRecipe.required.filter((key) => !['Id', 'Revision'].includes(key)));
});
