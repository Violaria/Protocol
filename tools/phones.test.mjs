import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Ajv from 'ajv/dist/2020.js';
import {ClassifyFault, ProtocolLimits} from '../bindings/typescript/index.js';

const schema = JSON.parse(readFileSync(new URL('../schema/protocol.json',import.meta.url)));
const validate = name => new Ajv({strict:false}).compile({...schema,$ref:'#/$defs/'+name});
const PhoneId = '1'.repeat(64);
const ConnectionId = '12345678-1234-4567-8901-123456789012';
const Applications = [{Package:'org.example.test',Actions:['Observe']}];

test('old device grants remain readable but phone grants require exact targets',()=>{
  const valid = validate('RecipeDeviceGrant');
  const old = {Device:'*',Abilities:['Commands']};
  assert.ok(valid(old));
  const grant = {...old,Device:'node',Phones:[{PhoneId,Applications}]};
  assert.ok(valid(grant));
  for (const bad of [{...grant,Device:'*'},{...grant,Phones:[]},{...grant,Phones:[{PhoneId:'*',Applications}]},
    {...grant,Phones:[{PhoneId,Applications:[{Package:'*',Actions:['Observe']}]}]},
    {...grant,Phones:[{PhoneId,Applications:[{Package:'org.example',Actions:['Shell']}]}]}])
    assert.equal(valid(bad),false);
});

test('device reports omit transport secrets and bind a live connection',()=>{
  const valid = validate('PhoneReport');
  const data = {Registration:ConnectionId,Kind:'Usb',State:'Offline',Name:'Test',Applications};
  assert.ok(valid(data));
  assert.ok(valid({...data,Applications:[]}));
  assert.ok(valid({...data,State:'Connected',ConnectionId}));
  for (const bad of [{...data,ConnectionId},{...data,State:'Connected'},{...data,Serial:'secret'},
    {...data,Name:'bad\nname'}]) assert.equal(valid(bad),false);
  assert.equal(schema.$defs.DeviceCapabilities.properties.Phones.maxItems,ProtocolLimits.PhonesPerDevice);
  assert.equal(ClassifyFault('Phone.Protected'),'Forbidden');
});

test('phone input requires a reference, never arbitrary text, coordinates or shell',()=>{
  const valid = validate('PhoneOperation');
  const input = {PhoneId,ConnectionId,Generation:1,Package:'org.example.test',Action:'Input',
    Reference:ConnectionId,ContentId:ConnectionId,ObservationId:ConnectionId};
  assert.ok(valid(input));
  for (const key of ['Generation','ConnectionId','Reference','ContentId','ObservationId']) {
    const copy = {...input};
    delete copy[key];
    assert.equal(valid(copy),false);
  }
  for (const bad of [{Text:'hello'},{X:9},{Key:'Enter'},{Action:'Shell'},{Action:'Tap'}])
    assert.equal(valid({...input,...bad}),false);
});

test('node ownership is not supplied by a model and generation is required after acquire',()=>{
  const valid = validate('PhoneDispatch');
  const request = {PhoneId,ConnectionId,Registration:ConnectionId,Package:'org.example.test',
    Phase:'Acquire',Owner:PhoneId,Action:'Observe',DeadlineMs:100};
  assert.ok(valid(request));
  assert.equal(valid({...request,Generation:1}),false);
  for (const Phase of ['Renew','Release','Execute']) {
    assert.equal(valid({...request,Phase}),false);
    assert.equal(valid({...request,Phase,Generation:1}),Phase!=='Execute');
  }
  const input = validate('PhoneTapInput');
  const tap = {PhoneId,Package:request.Package,ObservationId:ConnectionId,Reference:ConnectionId};
  assert.ok(input(tap));
  for (const bad of [{Owner:PhoneId},{Generation:1},{ConnectionId},{X:1},{Text:'raw'}])
    assert.equal(input({...tap,...bad}),false);
});

test('phone approval binds the live connection without persisting device credentials or content',()=>{
  const valid = validate('ToolPreview');
  const Phone = {PhoneId,Package:'org.example.test',Action:'Tap',BindingDigest:PhoneId};
  const preview = {Kind:'Phone',Digest:PhoneId,Phone};
  assert.ok(valid(preview));
  for (const bad of [{Text:'raw'},{ConnectionId},{BindingDigest:'invalid'},{Owner:PhoneId}])
    assert.equal(valid({...preview,Phone:{...Phone,...bad}}),false);
});

test('a successful prepared phone action must confirm its own preview without raw device content',()=>{
  const valid = validate('ToolResult');
  const Preview = {Kind:'Phone',Digest:PhoneId,Phone:{PhoneId,Package:'org.example.test',Action:'Tap',BindingDigest:PhoneId}};
  const Phone = {Preview,Applied:true,Verified:true};
  const result = {Name:'PhoneTap',CallId:'call',IsError:false,Content:{},Artifacts:[],Receipt:{Kind:'Phone',Phone}};
  assert.ok(valid(result));
  assert.equal(valid({...result,IsError:true}),false);
  for (const bad of [{Text:'raw'},{Verified:false},{Applied:false},{Preview:{}}])
    assert.equal(valid({...result,Receipt:{Kind:'Phone',Phone:{...Phone,...bad}}}),false);
});

test('phone crops are fixed-size monochrome reads with no observation or receipt',()=>{
  const valid = validate('PhoneExecution');
  const frame = {Applied:false,Verified:true,Pixels:Buffer.alloc(256*32).toString('base64')};
  assert.ok(valid(frame));
  for (const bad of [{Pixels:'raw'},{Pixels:frame.Pixels+'='},{Applied:true},{Verified:false},{Text:'raw'}])
    assert.equal(valid({...frame,...bad}),false);
  const input = validate('PhoneScreenshotInput');
  const crop = {PhoneId,Package:'org.example.test',ObservationId:ConnectionId,Reference:ConnectionId};
  assert.ok(input(crop));
  for (const bad of [{X:0},{Endpoint:'server'},{Reference:undefined},{ObservationId:undefined}])
    assert.equal(input({...crop,...bad}),false);
});

test('operator handoff binds changes to inspection and keeps enrollment details private',()=>{
  const check = validate('PhoneHandoffRequest');
  const inspect = {PhoneId,Operation:'Inspect'};
  assert.ok(check(inspect));
  assert.equal(check({...inspect,Version:PhoneId}),false);
  for (const Operation of ['Pause','Takeover','Return']) {
    assert.equal(check({PhoneId,Operation}),false);
    const change = {PhoneId,Operation,Version:PhoneId};
    assert.ok(check(change));
    for (const bad of [{ConnectionId},{Registration:ConnectionId},{Operation:'Tap'},{Version:'x'}])
      assert.equal(check({...change,...bad}),false);
  }
  const view=validate('PhoneHandoffView');
  const result={PhoneId,Version:PhoneId,State:'Paused'};
  assert.ok(view(result));
  assert.equal(view({...result,ConnectionId}),false);
});

test('business calls only reference a live observation and never carry approval or payment fields',()=>{
  for(const action of ['OpenChat','SendMessage','Checkout','Bill']){
    const check=validate('Phone'+action+'Input');
    const input={PhoneId,Package:'org.armillary.fixture',ObservationId:ConnectionId};
    assert.ok(check(input));
    for(const bad of [{Reference:ConnectionId},{ObservationId:undefined},{Body:'x'},{Approve:true},{Pay:true}])
      assert.equal(check({...input,...bad}),false);
  }
  const check=validate('PhonePlan');
  const plan={PhoneId,Package:'org.armillary.fixture',Action:'SendMessage',BindingDigest:PhoneId};
  assert.equal(check(plan),false);
  assert.ok(check({...plan,ReviewId:ConnectionId}));
  assert.equal(check({...plan,ReviewId:ConnectionId,Body:'private'}),false);
});

test('operator previews separate chat, checkout and bill and exclude passwords and full account numbers',()=>{
  const check=validate('PhoneReview');
  const bill={Kind:'Bill',ReviewId:ConnectionId,Institution:'Test',Period:'2026-12',AccountTail:'0012',Amount:'10.01'};
  assert.ok(check(bill));
  for(const bad of [{AccountTail:'12345'},{Amount:'-2'},{Period:'x\ny'},{Password:'x'},{Body:'x'},{Account:'name'}])
    assert.equal(check({...bill,...bad}),false);
  const send={Kind:'SendMessage',ReviewId:ConnectionId,Recipient:'A',ContactId:'one',Account:'test',Body:'Hello'};
  assert.ok(check(send));
  assert.equal(check({...send,Kind:'OpenChat'}),false);
  assert.equal(check({...send,ContactId:undefined}),false);
  assert.ok(check({Kind:'Checkout',ReviewId:ConnectionId,Amount:'0.00'}));
  const view=validate('PhoneHandoffView');
  const paused={PhoneId,State:'Paused',Version:PhoneId,Preview:bill};
  assert.ok(view(paused));
  assert.equal(view({...paused,State:'Human'}),false);
});

test('schema 60 compatibility matrix keeps device defaults separate from exact grants',()=>{
  const valid = validate('RecipeDeviceGrant');
  const restricted = [{Device:'A',Abilities:['Commands']}];
  const phoneOnly = [{Device:'A',Abilities:[],Phones:[{PhoneId,Applications}]}];
  const snapshot = structuredClone(phoneOnly);
  for(const [devices,commands,observe] of [
    [undefined,true,false],[[],false,false],[restricted,true,false],
    [phoneOnly,false,true],[snapshot,false,true],
    [[{Device:'*',Abilities:['Commands']}],true,false]
  ]) {
    for(const row of devices??[]) assert.ok(valid(row));
    assert.equal(devices===undefined || devices.some(d=>d.Abilities.includes('Commands')),commands);
    assert.equal(devices?.some(d=>d.Device==='A' && d.Phones?.some(p=>p.PhoneId===PhoneId))??false,observe);
  }
  const report={Registration:ConnectionId,Kind:'Usb',State:'Offline',Name:'Test',Applications};
  assert.ok(validate('PhoneReport')(report));
  const inspect=validate('PhoneHandoffView');
  for(const State of ['Busy','Paused','Review']) assert.ok(inspect({PhoneId,State,Version:PhoneId}));
});

test('independent grants require an exact binding and cannot mix grant formats',()=>{
  const recipe=structuredClone(schema.$defs.AgentRecipe);
  recipe.required=[];
  const valid=new Ajv({strict:false}).compile({...schema,$ref:undefined,...recipe});
  const grant={PhoneId,Applications,BindingRevision:1};
  assert.ok(valid({Devices:[],Phones:[grant]}));
  assert.ok(valid({Phones:[]}));
  assert.ok(valid({}));
  for(const bad of [{PhoneId,Applications},{...grant,PhoneId:'*'},{...grant,BindingRevision:0}])
    assert.equal(valid({Phones:[bad]}),false);
  assert.equal(valid({Phones:[],Devices:[{Device:'A',Abilities:[],Phones:[{PhoneId,Applications}]}]}),false);
  const access=validate('ResourceGrants');
  const all={Kind:'All'};
  const old={Models:all,Recipes:all,Workspaces:all};
  assert.ok(access(old));
  assert.ok(access({...old,Phones:{Kind:'Ids',Ids:[]}}));
  assert.equal(access({...old,Phones:{Kind:'Ids',Ids:['*']}}),false);
});

test('web enrollment accepts only a local ticket and a display name',()=>{
  const valid = validate('PhoneSelection');
  const choice = {Device:'node',Ticket:'12345678-1234-4123-8123-123456789012',Name:'Android'};
  assert.ok(valid(choice));
  for (const extra of [{Target:'remote'},{Applications:[]},{RemoteHandoff:true},{Ticket:'*'},{Name:'bad\nname'}])
    assert.equal(valid({...choice,...extra}),false);
});

test('screen links are restricted to human control',()=>{
  const valid=validate('PhoneHandoffView');
  const receipt={PhoneId,Version:PhoneId,State:'Human',ScreenUrl:'https://screen.example/stream'};
  assert.ok(valid(receipt));
  for(const State of ['Busy','Ready','Review','Local','Returned','Paused'])
    assert.equal(valid({...receipt,State}),false);
  assert.equal(valid({...receipt,ScreenUrl:'http://screen.example'}),false);
});

test('watch frames carry a binding and no control address',()=>{
  const valid = validate('PhoneScreenFrame');
  const frame = {BindingRevision:3,Jpeg:'/9j/AA=='};
  assert.ok(valid(frame));
  for (const extra of [{ScreenUrl:'https://example.org/'},{BindingRevision:0},{Jpeg:'https://example.org/'}])
    assert.equal(valid({...frame,...extra}),false);
});
