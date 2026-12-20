'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {normalizeConfig}=require('../lib/config');
const {normalizeInfo,ClientDriver}=require('../lib/drivers/client');
const {FullyDriver}=require('../lib/drivers/fully');
const {DisplayRules}=require('../lib/display-rules');
const {TabletManager}=require('../lib/manager');

const token='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789token';
const brightness={device:'Samsung',mode:'auto',source:'camera',sensorId:'',lowLux:25,highLux:60,darkBrightness:20,lightBrightness:80};
const motion={device:'Samsung',mode:'auto',source:'camera',sensorId:'',delaySeconds:10,invert:true};
const config=(br=brightness,mr=motion)=>({credential1:token,devices:[
    {name:'Samsung',host:'192.0.2.1',driver:'client'},
    {name:'Fully',host:'192.0.2.2',driver:'fully'}
],brightnessRules:[br],motionRules:[mr]});
const response=(more={})=>({apiVersion:1,model:'Samsung',brightness:50,blanked:false,...more});
test('camera source needs no external sensor and cannot be configured on Fully',()=>{
    let c=normalizeConfig(config());
    assert.equal(c.errors.length,0);
    assert.equal(c.devices[0].brightnessRule.source,'camera');
    assert.equal(c.devices[0].motionRule.invert,false);
    assert.equal(c.cameraPollMs,3000);
    c=normalizeConfig(config({...brightness,device:'Fully'},{...motion,device:'Fully'}));
    assert.equal(c.devices[1].brightnessRule.mode,'manual');
    assert.equal(c.devices[1].motionRule.mode,'manual');
    assert.equal(c.errors.length,2);
    c=normalizeConfig(config({...brightness,highLux:101},motion));
    assert.equal(c.devices[0].brightnessRule.mode,'manual');
    assert.equal(c.errors.length,1);
});
test('camera response only publishes valid numeric and boolean readings while active',()=>{
    let r=normalizeInfo(response({cameraActive:true,cameraBrightness:37,cameraMotion:false,cameraStatus:'active'}));
    assert.equal(r['info.cameraBrightness'],37);
    assert.equal(r['info.cameraMotion'],false);
    r=normalizeInfo(response({cameraActive:false,cameraBrightness:37,cameraMotion:true,cameraStatus:'off'}));
    assert.equal(r['info.cameraBrightness'],undefined);
    assert.equal(r['info.cameraMotion'],undefined);
    r=normalizeInfo(response({cameraActive:true,cameraBrightness:101,cameraMotion:'true'}));
    assert.equal(r['info.cameraBrightness'],undefined);
    assert.equal(r['info.cameraMotion'],undefined);
    r=normalizeInfo(response());
    assert.equal(r['info.cameraActive'],undefined);
    assert.equal(new FullyDriver({}).stateKeys.has('info.cameraMotion'),false);
});
test('camera brightness and motion both use fresh current values, not foreign states',async()=>{
    let time=0;
    const commands=[],states=new Map();
    const a={
        setTimeout, clearTimeout,
        async setStateAsync(id,s){states.set(id,s.val);},
        async getForeignStateAsync(){throw new Error('camera must not query an external sensor');}
    };
    const cfg=normalizeConfig(config()).devices[0];
    const d={commands:new Set(['display.blank','display.brightness']),async execute(k,v){commands.push([k,v]);}};
    const r=new DisplayRules(a,cfg,d,undefined,()=>time);
    const values=new Map([['info.cameraActive',true],['info.cameraBrightness',20],['info.cameraMotion',false],['display.brightness',50],['display.blank',false]]);
    await r.apply(values);
    assert.deepEqual(commands,[['display.brightness',20]]);
    assert.equal(states.get('Samsung.automation.relativeLight'),20);
    assert.equal(states.get('Samsung.automation.lux'),null);
    values.set('display.brightness',20);
    time=10000;
    await r.apply(values);
    assert.deepEqual(commands[1],['display.blank',true]);
    values.set('display.blank',true);
    values.set('info.cameraMotion',true);
    values.set('info.cameraBrightness',70);
    await r.apply(values);
    assert.deepEqual(commands.slice(2),[['display.blank',false],['display.brightness',80]]);
    values.set('info.cameraActive',false);
    time=30000;
    await r.apply(values);
    assert.equal(commands.length,4);
    assert.equal(states.get('Samsung.automation.motionStatus'),'waitingForCamera');
    assert.equal(states.get('Samsung.automation.brightnessStatus'),'waitingForCamera');
    assert.equal(states.get('Samsung.automation.relativeLight'),null);
    values.set('info.cameraActive',true);
    values.delete('info.cameraMotion');
    values.delete('info.cameraBrightness');
    await r.apply(values);
    assert.equal(commands.length,4);
});
test('manager camera state clearing, fast polling only while active and no foreign subscription',async t=>{
    const states=new Map();
    let raw=response({cameraActive:true,cameraStatus:'active',cameraBrightness:50,cameraMotion:false}),offline=false;
    const a={
        setTimeout, clearTimeout,
        namespace:'tablet-manager.0',config:config(),log:{info(){},warn(){}},
        async setObjectNotExistsAsync(){},async extendObjectAsync(){},
        async setStateAsync(id,s){states.set(id,s.val);},
        subscribeStates(){},
        async subscribeForeignStatesAsync(){assert.fail('camera has no foreign subscription');}
    };
    const m=new TabletManager(a,{driverFactory:d=>d.driver==='client'?new ClientDriver(d,{fetchImpl:async()=>{
        if(offline)throw new Error('offline');
        return new Response(JSON.stringify(raw));
    }}):{commands:new Set(),async read(){return {};}}});
    await m.start();
    t.after(async()=>{if(!m.stopping)await m.stop();});
    await m.testConnections();
    const d=m.devices.get('Samsung');
    assert.equal(states.get('Samsung.info.cameraBrightness'),50);
    assert.equal(m.pollDelay(d),3000);
    raw=response({cameraActive:false,cameraStatus:'off',cameraBrightness:99,cameraMotion:true});
    await m.testConnections();
    assert.equal(m.pollDelay(d),30000);
    assert.equal(states.get('Samsung.info.cameraBrightness'),null);
    assert.equal(states.get('Samsung.info.cameraMotion'),null);
    raw=response();
    await m.testConnections();
    assert.equal(states.get('Samsung.info.cameraStatus'),'unsupported');
    offline=true;
    await m.testConnections();
    assert.equal(states.get('Samsung.info.cameraActive'),false);
    assert.equal(states.get('Samsung.info.cameraStatus'),'tabletOffline');
});
