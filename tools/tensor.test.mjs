import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import Ajv from 'ajv/dist/2020.js';

const load = file => JSON.parse(readFileSync(new URL('../'+file, import.meta.url)));
const schema = load('schema/protocol.json');
const capability = load('capabilities/tensor.infer.v1.json');
const compile = value => new Ajv({strict:false,validateFormats:false}).compile(value);
const wire = name => compile({...schema, $id:undefined, $ref:'#/$defs/'+name});
const spec = {Name:'x', Datatype:'FP32', Shape:[-1,3,224,224]};
const input = {Inputs:[{...spec,Shape:[1,3,224,224],ArtifactId:'artifact'}], Outputs:['y']};

test('tensor contracts allow dynamic dimensions but tensor payloads must be concrete and artifact-backed',()=>{
  const contract = {Inputs:[spec],Outputs:[{Name:'y',Datatype:'BYTES',Shape:[-1]}]};
  assert.ok(wire('TensorContract')(contract));
  assert.ok(compile(capability.ParametersSchema)({Contract:contract}));
  for(const valid of [wire('TensorInput'),compile(capability.InputSchema)]){
    assert.ok(valid(input));
    for(const change of [{Shape:spec.Shape},{Shape:Array(9).fill(2)},{ArtifactId:''},{Data:'inline'},{Datatype:'FP8'}])
      assert.ok(!valid({...input,Inputs:[{...input.Inputs[0],...change}]}));
    assert.ok(!valid({...input,Outputs:['y','y']}));
    assert.ok(!valid({...input,Inputs:Array(17).fill(input.Inputs[0])}));
  }
});
