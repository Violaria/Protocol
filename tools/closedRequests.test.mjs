// Request bodies are closed objects. Every object a route's request can contain names its fields, except the values
// listed here, which hold data rather than structure. A valid request fixture with one more field is refused.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import Ajv from 'ajv/dist/2020.js';

const schema = JSON.parse(readFileSync(new URL('../schema/protocol.json', import.meta.url)));
const routes = JSON.parse(readFileSync(new URL('../http/routes.json', import.meta.url)));
const fixtures = JSON.parse(readFileSync(new URL('../fixtures/wire.json', import.meta.url)));
const definitions = schema.$defs;

// Paths of values that stay open, each with the reason.
const OPEN = new Map([
  // JSON Schema documents a caller or administrator writes.
  ['ModelCallRequest.OutputSchema', 'JSON Schema document'],
  ['ModelCallTool.InputSchema', 'JSON Schema document'],
  ['CapabilityDefinition.InputSchema', 'JSON Schema document'],
  ['CapabilityDefinition.OutputSchema', 'JSON Schema document'],
  ['CapabilityDefinition.ParametersSchema', 'JSON Schema document'],
  ['EventTriggerSchedule.PayloadSchema', 'JSON Schema document'],
  // Data a tool, job, trigger or workflow carries.
  ['ToolCall.Arguments', 'tool arguments'],
  ['ToolResult.Content', 'tool result'],
  ['JobOutcome.Content', 'job result'],
  ['JobPlan.Input', 'job input'],
  ['CapabilityTrialRequest.Input', 'capability input, checked against the capability schema'],
  ['JobPlan.Prepared', 'prepared job input'],
  ['JobInteractionRequest.Operation', 'executor-validated interaction'],
  ['JobInteractionReceipt.Value', 'executor interaction receipt'],
  ['ArtifactRef.Metadata', 'artifact metadata'],
  ['TriggerEventRequest.Payload', 'event payload'],
  ['WorkflowDefinition.InputSchema', 'workflow input schema'],
  ['WorkflowDefinition.OutputSchema', 'workflow output schema'],
  ['WorkflowDefinition.Output', 'workflow output mapping'],
  ['WorkflowNode.Config', 'registered executor configuration'],
  ['WorkflowNode.Input', 'workflow input mapping'],
  ['WorkflowNode.When', 'workflow condition mapping'],
  ['WorkflowSignalRequest.Payload', 'signal payload'],
  ['WorkflowRunInput.Input', 'workflow input'],
  ['WorkflowTriggerAction.Input', 'workflow input'],
  // Native parameters of administrator configuration and of the research previews built from it.
  ['BackendInstance.Parameters', 'native instance parameters'],
  ['ModelBinding.Parameters', 'native model parameters'],
  ['CapabilityBinding.Parameters', 'native capability parameters'],
  ['ModelRequestLayer.Parameters', 'native request layer'],
  ['ModelRequestLayer.Aliases', 'native parameter aliases'],
  ['ModelRecipeOptions.Aliases', 'native parameter aliases'],
  ['ModelEnumControl.Native', 'native control mapping'],
  ['ModelBooleanControl.WhenTrue', 'native control mapping'],
  ['ModelBooleanControl.WhenFalse', 'native control mapping'],
  ['WebSearchRecipe.NativeParameters', 'native search parameters'],
  ['ResearchSearchRequest.NativeOverrides', 'native search parameters of a preview'],
]);

const requestTypes = [...new Set(routes.map((route) => route[3]).filter((type) => type && type !== '*'))].sort();

/** Paths of objects reachable from `name` that do not close their fields, and of values open to any JSON. */
function openings(name) {
  const found = new Set();
  const seen = new Set();
  function visit(node, path) {
    if (!node || typeof node !== 'object') return;
    if (node.$ref) {
      const target = node.$ref.split('/').at(-1);
      if (!seen.has(target)) {
        seen.add(target);
        visit(definitions[target], target);
      }
      return;
    }
    if (OPEN.has(path)) return;
    if (Object.keys(node).length === 0) found.add(`${path}: any value`);
    if (node.properties) {
      if (node.additionalProperties !== false) found.add(`${path}: open object`);
      for (const [field, value] of Object.entries(node.properties)) visit(value, `${path}.${field}`);
    } else if (node.type === 'object' && node.additionalProperties === undefined) {
      found.add(`${path}: open object`);
    }
    if (node.additionalProperties && typeof node.additionalProperties === 'object') {
      visit(node.additionalProperties, `${path}[*]`);
    }
    if (node.items) visit(node.items, `${path}[]`);
    // An alternative with a type or reference is a shape of its own; other alternatives, allOf members and
    // conditions only constrain the shape around them.
    for (const branch of [...(node.oneOf ?? []), ...(node.anyOf ?? [])]) {
      if (branch.type || branch.$ref) visit(branch, path);
    }
  }
  visit({ $ref: `#/$defs/${name}` }, name);
  return [...found].sort();
}

test('every object a request can contain names its fields', () => {
  const open = requestTypes.flatMap(openings);
  assert.deepEqual([...new Set(open)], []);
});

test('every listed open value exists', () => {
  for (const path of OPEN.keys()) {
    const [type, field] = path.split('.');
    assert(definitions[type]?.properties?.[field], path);
  }
});

const ajv = new Ajv({ strict: false, validateFormats: false });
for (const fixture of fixtures.filter((entry) => entry.Valid && requestTypes.includes(entry.Type))) {
  test(`${fixture.Name}: one more field is refused`, () => {
    const validate = ajv.compile({ ...schema, $id: undefined, $ref: `#/$defs/${fixture.Type}` });
    assert(validate(fixture.Value));
    assert(!validate({ ...fixture.Value, unnamedField: true }));
  });
}
