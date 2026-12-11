import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {ParseSkillCommand} from '../bindings/typescript/commands.js';
for(const c of JSON.parse(readFileSync(new URL('../fixtures/commands.json',import.meta.url))).Cases)test('Skill alias '+c.Input.slice(0,45),()=>assert.deepEqual(ParseSkillCommand(c.Input)??null,c.Expected));
