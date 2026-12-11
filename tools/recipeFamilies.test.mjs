import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('family roots contain exactly the editable fields of an AgentRecipe', () => {
  const { AgentRecipe, RecipeRoot } = JSON.parse(readFileSync(new URL('../schema/protocol.json', import.meta.url))).$defs;
  const { Id: id, Revision: revision, ...fields } = AgentRecipe.properties;
  assert.deepEqual(RecipeRoot.properties, fields);
  assert.deepEqual(RecipeRoot.required, AgentRecipe.required.filter((key) => !['Id', 'Revision'].includes(key)));
});
