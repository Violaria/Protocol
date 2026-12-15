import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Ajv from 'ajv/dist/2020.js';
const schema = JSON.parse(readFileSync(new URL('../schema/protocol.json',import.meta.url)));
const valid = new Ajv({strict:false}).compile({...schema,$ref:'#/$defs/GatewayPrice'});
test('prices have exactly one owner, selector and pricing method',()=>{
  const base={Id:'p',Revision:1,Metric:'Input',Unit:'Token',Currency:'USD',EffectiveFromUnixMs:0};
  const legacy={...base,Instance:{Id:'api'},PricePerUnit:'0.004'};
  const discount={...base,Scope:'Provider',Provider:'OpenAI',ModelPattern:'gpt-*',Multiplier:'0.8',When:{InputAtLeast:200}};
  assert.ok(valid(legacy));
  assert.ok(valid(discount));
  for (const bad of [base,{...legacy,Multiplier:'2'},{...legacy,Provider:'OpenAI'},{...discount,Instance:{Id:'api'}},
    {...discount,Model:'gpt-6'},{...discount,ModelPattern:'*gpt'},{...discount,Scope:'Instance'},{...discount,When:{}}])
    assert.equal(valid(bad),false);
});
test('billing revisions distinguish reporting, direct pairs and instance currencies',()=>{
  const rule = new Ajv({strict:false}).compile({...schema,$ref:'#/$defs/GatewayBillingRule'});
  const fx={Kind:'ExchangeRates',From:'CNY',To:'GBP',Rate:'0.11',EffectiveFromUnixMs:10,Revision:1,Source:'contract'};
  assert.ok(rule(fx));
  assert.ok(rule({Kind:'Reporting',ReportingCurrency:'USD',Revision:1}));
  assert.ok(rule({Kind:'Instance',InstanceId:'a',BillingCurrency:'CNY',Revision:1}));
  for(const bad of [{...fx,ReportingCurrency:'USD'},{...fx,Source:''},{...fx,From:'gbp'},{...fx,Rate:0.11},{...fx,Kind:'Instance'}])assert.equal(rule(bad),false);
});
