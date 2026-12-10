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
  ['ModelCallRequest.outputSchema', 'JSON Schema document'],
  ['ModelCallTool.inputSchema', 'JSON Schema document'],
  ['CapabilityDefinition.inputSchema', 'JSON Schema document'],
  ['CapabilityDefinition.outputSchema', 'JSON Schema document'],
  ['CapabilityDefinition.parametersSchema', 'JSON Schema document'],
  ['EventTriggerSchedule.payloadSchema', 'JSON Schema document'],
  // Data a tool, job, trigger or workflow carries.
  ['ToolCall.arguments', 'tool arguments'],
  ['ToolResult.content', 'tool result'],
  ['JobOutcome.content', 'job result'],
  ['JobPlan.input', 'job input'],
  ['JobPlan.prepared', 'prepared job input'],
  ['JobInteractionRequest.operation', 'executor-validated interaction'],
  ['JobInteractionReceipt.value', 'executor interaction receipt'],
  ['ArtifactRef.metadata', 'artifact metadata'],
  ['TriggerEventRequest.payload', 'event payload'],
  ['WorkflowDefinition.inputSchema', 'workflow input schema'],
  ['WorkflowDefinition.outputSchema', 'workflow output schema'],
  ['WorkflowDefinition.output', 'workflow output mapping'],
  ['WorkflowNode.config', 'registered executor configuration'],
  ['WorkflowNode.input', 'workflow input mapping'],
  ['WorkflowNode.when', 'workflow condition mapping'],
  ['WorkflowSignalRequest.payload', 'signal payload'],
  ['WorkflowRunInput.input', 'workflow input'],
  ['WorkflowTriggerAction.input', 'workflow input'],
  // Native parameters of administrator configuration and of the research previews built from it.
  ['BackendInstance.parameters', 'native instance parameters'],
  ['ModelBinding.parameters', 'native model parameters'],
  ['CapabilityBinding.parameters', 'native capability parameters'],
  ['ModelRequestLayer.parameters', 'native request layer'],
  ['ModelRequestLayer.aliases', 'native parameter aliases'],
  ['ModelRecipeOptions.aliases', 'native parameter aliases'],
  ['ModelEnumControl.native', 'native control mapping'],
  ['ModelBooleanControl.whenTrue', 'native control mapping'],
  ['ModelBooleanControl.whenFalse', 'native control mapping'],
  ['WebSearchRecipe.nativeParameters', 'native search parameters'],
  ['ResearchSearchRequest.nativeOverrides', 'native search parameters of a preview'],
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
for (const fixture of fixtures.filter((entry) => entry.valid && requestTypes.includes(entry.type))) {
  test(`${fixture.name}: one more field is refused`, () => {
    const validate = ajv.compile({ ...schema, $id: undefined, $ref: `#/$defs/${fixture.type}` });
    assert(validate(fixture.value));
    assert(!validate({ ...fixture.value, unnamedField: true }));
  });
}
