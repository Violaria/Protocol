import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {ParseSkillCommand} from '../bindings/typescript/commands.js';
for(const c of JSON.parse(readFileSync(new URL('../fixtures/commands.json',import.meta.url))).cases)test('Skill alias '+c.input.slice(0,45),()=>assert.deepEqual(ParseSkillCommand(c.input)??null,c.expected));
