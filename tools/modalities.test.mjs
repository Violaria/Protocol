import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import Ajv from "ajv/dist/2020.js";

const load = (file) =>
  JSON.parse(readFileSync(new URL("../" + file, import.meta.url)));
const schema = load("schema/protocol.json");
const compile = (value) =>
  new Ajv({ strict: false, validateFormats: false }).compile(value);
const wire = (name) =>
  compile({ ...schema, $id: undefined, $ref: "#/$defs/" + name });

const option = (Name) => ({ Name });
const decision = {
  State: "I was charged twice for one order.",
  Questions: [
    {
      Name: "Refund",
      Kind: "Binary",
      Question: "Does the customer ask for a refund?",
    },
    {
      Name: "Topic",
      Kind: "Choice",
      Question: "Which team handles it?",
      Options: ["Billing", "Shipping"].map(option),
    },
    {
      Name: "Urgency",
      Kind: "Score",
      Question: "How urgent is it?",
      Options: ["Low", "Medium", "High"].map(option),
    },
  ],
};

test("decision questions carry options exactly when their kind ranks options", () => {
  const capability = load("capabilities/text.decide.v1.json");
  for (const valid of [
    wire("DecisionInput"),
    compile(capability.InputSchema),
  ]) {
    assert.ok(valid(decision));
    assert.ok(
      valid({
        ...decision,
        Images: ["a"],
        Questions: [{ Name: "Face", Kind: "Box", Question: "Face", Image: 0 }],
      }),
    );
    const [binary, choice, score] = decision.Questions;
    for (const question of [
      { ...binary, Options: choice.Options },
      { ...binary, Image: 0 },
      { ...choice, Options: undefined },
      { ...choice, Image: 1 },
      {
        ...score,
        Options: Array.from({ length: 11 }, (_, i) => option("L" + i)),
      },
      { ...binary, Kind: "Rank" },
      { ...binary, Name: "1st" },
    ]) {
      assert.ok(
        !valid({
          ...decision,
          Questions: [JSON.parse(JSON.stringify(question))],
        }),
        JSON.stringify(question),
      );
    }
    assert.ok(!valid({ ...decision, Questions: Array(17).fill(binary) }));
    assert.ok(!valid({ ...decision, Images: Array(5).fill("a") }));
  }
});

test("decision answers name their outcome and keep probabilities within range", () => {
  const capability = load("capabilities/text.decide.v1.json");
  const output = {
    Answers: [
      {
        Name: "Refund",
        Kind: "Binary",
        Outcome: "Answered",
        Probability: 0.97,
      },
      {
        Name: "Topic",
        Kind: "Choice",
        Outcome: "Answered",
        Choice: "Billing",
        Probabilities: [
          { Name: "Billing", Probability: 0.9 },
          { Name: "Shipping", Probability: 0.1 },
        ],
      },
      { Name: "Urgency", Kind: "Score", Outcome: "Refused" },
      {
        Name: "Face",
        Kind: "Box",
        Outcome: "Answered",
        Box: { Left: 0.1, Top: 0.2, Right: 0.5, Bottom: 0.6 },
      },
    ],
  };
  for (const valid of [
    wire("DecisionOutput"),
    compile(capability.OutputSchema),
  ]) {
    assert.ok(valid(output));
    assert.ok(
      !valid({ Answers: [{ ...output.Answers[0], Probability: 1.2 }] }),
    );
    assert.ok(
      !valid({ Answers: [{ ...output.Answers[0], Outcome: "Unknown" }] }),
    );
  }
});

test("generated audio is instrumental or has lyrics, within five minutes", () => {
  const capability = load("capabilities/audio.generate.v1.json");
  for (const valid of [
    wire("AudioGenerationInput"),
    compile(capability.InputSchema),
  ]) {
    assert.ok(
      valid({ Prompt: "Calm piano", Instrumental: true, DurationSeconds: 30 }),
    );
    assert.ok(
      valid({
        Prompt: "Folk song",
        Lyrics: "Stars over the hill",
        Instrumental: false,
      }),
    );
    assert.ok(
      !valid({ Prompt: "Calm piano", Instrumental: true, Lyrics: "Words" }),
    );
    assert.ok(!valid({ Prompt: "Long", DurationSeconds: 301 }));
    assert.ok(!valid({ Prompt: "" }));
  }
  const output = {
    AudioArtifactId: "a",
    DurationSeconds: 30.7,
    SampleRate: 44100,
    Channels: 2,
  };
  for (const valid of [
    wire("AudioGenerationOutput"),
    compile(capability.OutputSchema),
  ]) {
    assert.ok(valid(output));
    assert.ok(!valid({ ...output, Channels: 0 }));
  }
});

test("a capability trial names a published binding and an operation", () => {
  const valid = wire("CapabilityTrialRequest");
  assert.ok(
    valid({
      Binding: { Id: "Decide", Revision: 1 },
      Input: decision,
      OperationId: "op",
    }),
  );
  assert.ok(
    !valid({ Binding: { Id: "Decide" }, Input: decision, OperationId: "op" }),
  );
  assert.ok(
    !valid({ Binding: { Id: "Decide", Revision: 1 }, Input: decision }),
  );
});

const binding = (Id) => ({ Id, Revision: 1 });

test("voice settings name the bindings of their mode only", () => {
  const valid = wire("VoiceSettings");
  const pipeline = {
    Mode: "Pipeline",
    Transcribe: binding("Asr"),
    Synthesize: binding("Tts"),
  };
  const provider = {
    Mode: "Provider",
    Realtime: binding("Live"),
    Voice: "marin",
  };
  assert.ok(valid(pipeline));
  assert.ok(
    valid({ ...pipeline, ConvertVoice: binding("Rvc"), Language: "zh" }),
  );
  assert.ok(valid(provider));
  assert.ok(!valid({ Mode: "Pipeline", Transcribe: binding("Asr") }));
  assert.ok(!valid({ ...pipeline, Realtime: binding("Live") }));
  assert.ok(!valid({ ...provider, Synthesize: binding("Tts") }));
  assert.ok(!valid({ Mode: "Provider" }));
});

test("voice frames carry the member their type names", () => {
  const client = wire("VoiceClientFrame");
  const host = wire("VoiceHostFrame");
  const start = { Mode: "Provider", Realtime: binding("Live") };
  assert.ok(client({ Type: "Start", Start: start }));
  assert.ok(
    client({ Type: "Played", Played: { Turn: 1, Milliseconds: 1200 } }),
  );
  assert.ok(client({ Type: "Stop" }));
  assert.ok(!client({ Type: "Start" }));
  assert.ok(!client({ Type: "Stop", Played: { Turn: 1, Milliseconds: 0 } }));
  assert.ok(host({ Type: "Ready", SampleRate: 16000 }));
  assert.ok(host({ Type: "Heard", Turn: 1, Text: "Hello" }));
  assert.ok(host({ Type: "Interrupted", Turn: 2, HeardMilliseconds: 800 }));
  assert.ok(!host({ Type: "Reply", Turn: 1 }));
  assert.ok(!host({ Type: "Failed" }));
  const capability = load("capabilities/audio.realtime.v1.json");
  const input = compile(capability.InputSchema);
  assert.ok(input({ Link: "a".repeat(32) }));
  assert.ok(!input({ Link: "session" }));
});
