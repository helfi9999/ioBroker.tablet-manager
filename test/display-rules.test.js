'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {normalizeConfig}=require('../lib/config');
const {brightnessTarget,DisplayRules}=require('../lib/display-rules');
const {TabletManager}=require('../lib/manager');

const light='zigbee.0.light.illuminance';
const presence='zigbee.0.motion.occupancy';
const brightnessRow={device:'Samsung',mode:'auto',sensorId:light,lowLux:30,highLux:100,darkBrightness:20,lightBrightness:80};
const motionRow={device:'Samsung',mode:'auto',sensorId:presence,delaySeconds:60,invert:false};
const config=(brightnessRules=[],motionRules=[])=>({
    credential1:'secret',
    devices:[{name:'Samsung',host:'192.0.2.1'},{name:'Teclast',host:'192.0.2.2'}],
    brightnessRules,motionRules
});
class MockAdapter {
    setTimeout(...args) { return setTimeout(...args); }
    clearTimeout(timer) { clearTimeout(timer); }
    constructor() {
        this.namespace='tablet-manager.0';
        this.config=config([brightnessRow],[motionRow]);
        this.states=new Map();
        this.objects=new Map();
        this.log={info(){},warn(){}};
        this.foreign=new Map([[light,{val:20,ack:true}],[presence,{val:false,ack:true}]]);
        this.subscriptions=new Set();
    }
    async setStateAsync(id,state){this.states.set(id,state);}
    async setObjectNotExistsAsync(id,obj){if(!this.objects.has(id))this.objects.set(id,obj);}
    async extendObjectAsync(id,obj){this.objects.set(id,obj);}
    async getForeignObjectAsync(id){return {type:'state',common:{type:id===light?'number':'boolean',read:true}};}
    async getForeignStateAsync(id){return this.foreign.get(id);}
    async subscribeForeignStatesAsync(id){this.subscriptions.add(id);}
    async unsubscribeForeignStatesAsync(id){this.subscriptions.delete(id);}
    subscribeStates(){}
    value(k){return this.states.get('Samsung.automation.'+k)?.val;}
}
function setup({driver='fully',motion=true,brightness=true,invert=false}={}) {
    const a=new MockAdapter();
    let time=0;
    const commands=[];
    const d={id:'Samsung',driver,brightnessRule:brightness?brightnessRow:{mode:'manual'},motionRule:motion?{...motionRow,invert}:{mode:'manual'}};
    const key=driver==='client'?'display.blank':'display.screensaver';
    const values=new Map([[key,false],['display.brightness',50]]);
    const fake={commands:new Set([key,'display.brightness']),async execute(k,v){commands.push([k,v]);}};
    const r=new DisplayRules(a,d,fake,undefined,()=>time);
    return {a,r,key,values,commands,advance:seconds=>{time+=seconds*1000;}};
}

test('display configuration: manual defaults, independent modes, shared sensors allowed',()=>{
    let c=normalizeConfig(config());
    assert.ok(c.devices.every(d=>d.brightnessRule.mode==='manual'&&d.motionRule.mode==='manual'));
    c=normalizeConfig(config([brightnessRow,{...brightnessRow,device:'Teclast',darkBrightness:10}],[motionRow,{...motionRow,device:'Teclast',delaySeconds:90,invert:true}]));
    assert.equal(c.errors.length,0);
    assert.equal(c.devices[0].brightnessRule.darkBrightness,20);
    assert.equal(c.devices[1].brightnessRule.darkBrightness,10);
    assert.equal(c.devices[1].motionRule.delaySeconds,90);
    assert.equal(c.devices[1].motionRule.invert,true);
});
test('display configuration rejects inverted ranges, invalid settings and duplicates',()=>{
    for (const bad of [{...brightnessRow,lowLux:100},{...brightnessRow,lowLux:''},{...brightnessRow,lightBrightness:0},{...brightnessRow,darkBrightness:90},{...brightnessRow,sensorId:'tablet-manager.0.Samsung.automation.lux'}]) {
        const c=normalizeConfig(config([bad]));
        assert.equal(c.devices[0].brightnessRule.mode,'manual');
        assert.equal(c.errors.length,1);
    }
    for (const bad of [{...motionRow,delaySeconds:0},{...motionRow,delaySeconds:true},{...motionRow,invert:'false'},{...motionRow,sensorId:'zigbee.*.motion'}]) {
        const c=normalizeConfig(config([],[bad]));
        assert.equal(c.devices[0].motionRule.mode,'manual');
        assert.equal(c.errors.length,1);
    }
    const c=normalizeConfig(config([brightnessRow,brightnessRow],[motionRow,motionRow]));
    assert.equal(c.devices[0].brightnessRule.mode,'manual');
    assert.equal(c.devices[0].motionRule.mode,'manual');
});
test('brightness hysteresis is inclusive, unknown start does not choose a value',()=>{
    let previous;
    for (const [lux,expected] of [[50,undefined],[30,20],[45,20],[99,20],[100,80],[40,80],[30,20],[null,undefined],[-5,undefined],[NaN,undefined]]) {
        previous=brightnessTarget(lux,previous,brightnessRow);
        assert.equal(previous,expected);
    }
});
test('brightness automation follows lux and confirms state without rapid repeated writes',async()=>{
    const s=setup({motion:false});
    await s.r.init();
    await s.r.apply(s.values);
    assert.deepEqual(s.commands,[['display.brightness',20]]);
    assert.equal(s.a.value('brightnessStatus'),'awaitingReadback');
    await s.r.apply(s.values);
    assert.equal(s.commands.length,1);
    s.values.set('display.brightness',20);
    await s.r.apply(s.values);
    assert.equal(s.a.value('brightnessStatus'),'auto');
    s.a.foreign.set(light,{val:100,ack:true});
    await s.r.apply(s.values);
    assert.deepEqual(s.commands[1],['display.brightness',80]);
    s.a.foreign.set(light,{val:10,ack:false});
    await s.r.apply(s.values);
    assert.equal(s.commands.length,2);
    assert.equal(s.a.value('brightnessTarget'),null);
    s.a.foreign.set(light,{val:10,ack:true,q:0x42});
    await s.r.apply(s.values);
    assert.equal(s.commands.length,2);
    assert.equal(s.a.value('brightnessStatus'),'waitingForSensor');
});
for (const driver of ['fully','client']) test('motion: '+driver+' waits, blanks, restores on motion, and respects tap-to-dismiss',async()=>{
    const s=setup({driver,brightness:false});
    await s.r.init();
    await s.r.apply(s.values);
    s.advance(59);
    await s.r.apply(s.values);
    assert.equal(s.commands.length,0);
    s.advance(1);
    await s.r.apply(s.values);
    assert.deepEqual(s.commands,[[s.key,true]]);
    s.values.set(s.key,true);
    await s.r.apply(s.values);
    // User dismissed the black overlay/saver: a new complete idle interval is granted.
    s.values.set(s.key,false);
    await s.r.apply(s.values);
    assert.equal(s.a.value('idleSeconds'),0);
    assert.equal(s.commands.length,1);
    s.advance(60);
    await s.r.apply(s.values);
    assert.deepEqual(s.commands[1],[s.key,true]);
    s.values.set(s.key,true);
    s.a.foreign.set(presence,{val:true,ack:true});
    await s.r.apply(s.values);
    assert.deepEqual(s.commands[2],[s.key,false]);
    assert.equal(s.a.value('motionDetected'),true);
});
test('motion: sensor fault pauses rule and resets delay, inverted sensor supported',async()=>{
    const s=setup({brightness:false,invert:true});
    s.a.foreign.set(presence,{val:true,ack:true});
    await s.r.apply(s.values);
    s.advance(59);
    s.a.foreign.set(presence,{val:true,ack:true,q:0x20});
    await s.r.apply(s.values);
    assert.equal(s.a.value('motionStatus'),'waitingForSensor');
    s.advance(1);
    s.a.foreign.set(presence,{val:true,ack:true});
    await s.r.apply(s.values);
    assert.equal(s.commands.length,0);
    s.advance(60);
    await s.r.apply(s.values);
    assert.deepEqual(s.commands,[[s.key,true]]);
});
test('no actions in manual mode or without device readback; unknown sensor rejected',async()=>{
    const s=setup({motion:false,brightness:false});
    await s.r.apply(s.values);
    assert.equal(s.commands.length,0);
    const auto=setup();
    auto.values.clear();
    auto.a.foreign.set(presence,{val:true,ack:true});
    await auto.r.apply(auto.values);
    assert.equal(auto.commands.length,0);
    assert.equal(auto.a.value('motionStatus'),'waitingForReadback');
    auto.a.getForeignObjectAsync=async()=>({type:'state',common:{type:'string'}});
    await auto.r.apply(auto.values);
    assert.equal(auto.a.value('motionStatus'),'waitingForSensor');
    assert.equal(auto.a.value('brightnessStatus'),'waitingForSensor');
});
test('manager subscribes to motion, coalesces events, preserves manual operations, stops cleanly',async t=>{
    const a=new MockAdapter();
    a.config=config([brightnessRow],[motionRow]);
    const commands=[];
    let offline=false,screen=true,brightness=50;
    const m=new TabletManager(a,{driverFactory:d=>({
        commands:new Set(['display.screensaver','display.brightness']),
        async read(){
            if(offline&&d.id==='Samsung')throw new Error('offline');
            return {'display.screensaver':screen,'display.brightness':brightness};
        },
        async execute(key,val){
            commands.push([d.id,key,val]);
            if(key==='display.screensaver')screen=val;
            if(key==='display.brightness')brightness=val;
        }
    })});
    await m.start();
    t.after(async()=>{if(!m.stopping)await m.stop();});
    assert.deepEqual([...a.subscriptions],[presence]);
    await m.testConnections();
    assert.deepEqual(commands,[['Samsung','display.brightness',20]]);
    // Manual command is confirmed before normal automatic polling resumes.
    await m.stateChange('tablet-manager.0.Samsung.display.brightness',{val:55,ack:false});
    assert.equal(a.states.get('Samsung.display.brightness').val,55);
    a.foreign.set(presence,{val:true,ack:true});
    await m.stateChange(presence,{val:true,ack:true});
    const runtime=m.devices.get('Samsung');
    const timer=runtime.sensorTimer;
    await m.stateChange(presence,{val:true,ack:true});
    assert.equal(runtime.sensorTimer,timer);
    // Wait for the coalesced event, then drain the serialized queue.
    await new Promise(resolve=>setTimeout(resolve,650));
    await runtime.tail;
    assert.ok(commands.some(c=>c[0]==='Samsung'&&c[1]==='display.screensaver'&&c[2]===false));
    assert.ok(commands.every(c=>c[0]==='Samsung'));
    offline=true;
    await m.testConnections();
    assert.equal(a.value('motionStatus'),'tabletOffline');
    assert.equal(a.value('lux'),null);
    await m.stop();
    assert.equal(a.subscriptions.size,0);
    assert.equal(a.value('motionStatus'),'inactive');
});
