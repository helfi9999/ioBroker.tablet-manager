'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {normalizeConfig} = require('../lib/config');
const {Charger,automaticTarget} = require('../lib/charger');
const {TabletManager} = require('../lib/manager');

const socket = 'mqtt.0.socket.POWER';
const row = {device:'Samsung',mode:'auto',switchId:socket,min:30,max:85};
const config = chargers => ({credential1:'secret',devices:[{name:'Samsung',host:'192.0.2.1'},{name:'Teclast',host:'192.0.2.2'}],chargers});
class MockAdapter {
    setTimeout(...args) { return setTimeout(...args); }
    clearTimeout(timer) { clearTimeout(timer); }
    constructor() {
        this.namespace='tablet-manager.0';
        this.config=config([row]);
        this.states=new Map();
        this.objects=new Map();
        this.log={info(){},warn(){}};
        this.foreign={val:false,ack:true};
        this.object={type:'state',common:{type:'boolean',write:true,read:true}};
        this.writes=[];
    }
    async setStateAsync(id,state){this.states.set(id,state);}
    async setObjectNotExistsAsync(id,obj){if(!this.objects.has(id))this.objects.set(id,obj);}
    async extendObjectAsync(id,obj){this.objects.set(id,obj);}
    async getForeignObjectAsync(){return this.object;}
    async getForeignStateAsync(){return this.foreign;}
    async setForeignStateAsync(id,state){this.writes.push({id,...state});this.foreign={...state};}
    subscribeStates(){}
    value(key){return this.states.get('Samsung.charger.'+key)?.val;}
}
test('charger: individual limits and inclusive hysteresis',()=>{
    for (const [percent,current,expected] of [[30,false,true],[29,false,true],[30,true,undefined],[31,false,undefined],[84,true,undefined],[85,true,false],[90,true,false],[85,false,undefined],[null,false,undefined],[NaN,true,undefined],[-1,false,undefined],[101,true,undefined]]) {
        assert.equal(automaticTarget(percent,current,30,85),expected);
    }
});
test('charger configuration: off by default, individual limits and manual mode',()=>{
    let c=normalizeConfig(config());
    assert.ok(c.devices.every(d=>d.charger.mode==='off'));
    c=normalizeConfig(config([row,{device:'Teclast',mode:'manual',switchId:'zigbee.0.socket.state',min:10,max:95}]));
    assert.equal(c.errors.length,0);
    assert.deepEqual(c.devices[0].charger,{mode:'auto',switchId:socket,min:30,max:85,offlineChargeMinutes:0});
    assert.equal(c.devices[1].charger.mode,'manual');
});
test('charger configuration: invalid limits, own states, duplicates and shared plugs rejected',()=>{
    for (const bad of [{...row,min:85},{...row,min:true},{...row,min:''},{...row,max:101},{...row,switchId:'tablet-manager.0.Samsung.charger.power'},{...row,switchId:'system.adapter.foo.0.alive'}]) {
        const c=normalizeConfig(config([bad]));
        assert.equal(c.devices[0].charger.mode,'off');
        assert.equal(c.errors.length,1);
    }
    for (const rows of [[row,row],[row,{...row,device:'Teclast'}]]) {
        const c=normalizeConfig(config(rows));
        assert.ok(c.devices.every(d=>d.charger.mode==='off'));
        assert.ok(c.errors.length);
    }
});
test('charger automatic: no writes without fresh battery; observe confirmation before switching again',async()=>{
    const a=new MockAdapter();
    const c=new Charger(a,'Samsung',{...row});
    await c.init();
    await c.apply();
    assert.equal(a.value('status'),'waitingForBattery');
    await c.apply({battery:50});
    assert.equal(a.writes.length,0);
    await c.apply({battery:30});
    assert.deepEqual(a.writes,[{id:socket,val:true,ack:false}]);
    assert.equal(a.value('status'),'awaitingConfirmation');
    await c.apply({battery:90});
    assert.equal(a.writes.length,1);
    assert.equal(a.value('power'),null);
    a.foreign={val:true,ack:true};
    await c.apply({battery:50});
    assert.equal(a.value('power'),true);
    assert.equal(a.writes.length,1);
    await c.apply({battery:85});
    assert.deepEqual(a.writes[1],{id:socket,val:false,ack:false});
    // An unsolicited manual write in automatic mode may not operate the socket.
    a.foreign={val:false,ack:true};
    await c.apply({manual:true});
    assert.equal(a.writes.length,2);
});
test('charger: manual ignores battery and accepts only boolean requests',async()=>{
    const a=new MockAdapter();
    const c=new Charger(a,'Samsung',{...row,mode:'manual'});
    await c.init();
    assert.equal(a.objects.get('Samsung.charger.power').common.write,true);
    await c.apply({battery:10});
    await c.apply({manual:'true'});
    assert.equal(a.writes.length,0);
    await c.apply({manual:true});
    assert.equal(a.writes[0].val,true);
    a.foreign={val:true,ack:true};
    await c.apply({battery:99});
    assert.equal(a.writes.length,1);
    await c.apply({manual:false});
    assert.equal(a.writes[1].val,false);
});
test('charger: off, invalid object, unacknowledged or bad-quality state and abort never operate switch',async()=>{
    const a=new MockAdapter();
    const ctrl=new AbortController();
    const c=new Charger(a,'Samsung',row,ctrl.signal);
    a.object={type:'state',common:{type:'number',write:true}};
    await c.apply({battery:3});
    assert.equal(a.value('status'),'invalidSwitch');
    a.object={type:'state',common:{type:'boolean',write:true}};
    a.foreign={val:false,ack:true,q:0x42};
    await c.apply({battery:3});
    a.foreign={val:false,ack:false};
    await c.apply({battery:3});
    a.foreign={val:false,ack:true};
    ctrl.abort();
    await c.apply({battery:3});
    const disabled=new Charger(a,'Samsung',{...row,mode:'off'});
    await disabled.apply({manual:true});
    assert.equal(a.writes.length,0);
    assert.equal(a.value('status'),'off');
});
test('manager charger integration: invalid/offline battery never reused, isolated socket failure',async t=>{
    const a=new MockAdapter();
    let battery=50,offline=false;
    const m=new TabletManager(a,{driverFactory:d=>({
        commands:new Set(),
        async read(){
            if(d.id==='Teclast')return {'info.batteryLevel':20};
            if(offline)throw new Error('unreachable');
            return battery===undefined?{}:{'info.batteryLevel':battery};
        }
    })});
    await m.start();
    t.after(async()=>{if(!m.stopping)await m.stop();});
    await m.testConnections();
    battery=20;
    await m.testConnections();
    assert.equal(a.writes.length,1);
    a.foreign={val:true,ack:true};
    battery=90;
    await m.testConnections();
    assert.equal(a.writes.length,2);
    a.foreign={val:true,ack:true};
    battery=undefined;
    await m.testConnections();
    offline=true;
    await m.testConnections();
    assert.equal(a.writes.length,2);
    assert.equal(a.value('status'),'waitingForBattery');
    offline=false;
    battery=25;
    a.getForeignObjectAsync=async()=>{throw new Error('DB error');};
    await m.testConnections();
    assert.equal(a.value('status'),'switchError');
    assert.equal(a.states.get('Samsung.info.online').val,true);
    await m.stop();
    assert.equal(a.writes.length,2);
});
test('manager routes manual commands to the selected socket, even if tablet is offline',async t=>{
    const a=new MockAdapter();
    a.config=config([{...row,mode:'manual'}]);
    const m=new TabletManager(a,{driverFactory:()=>({commands:new Set(),async read(){throw new Error('offline');}})});
    await m.start();
    t.after(()=>m.stop());
    await m.testConnections();
    await m.stateChange('tablet-manager.0.Samsung.charger.power',{val:true,ack:false});
    assert.deepEqual(a.writes,[{id:socket,val:true,ack:false}]);
    a.foreign={val:true,ack:true};
    await m.testConnections();
    assert.equal(a.value('power'),true);
    await m.stateChange('tablet-manager.0.Samsung.charger.power',{val:false,ack:true});
    await m.stateChange('tablet-manager.0.Teclast.charger.power',{val:false,ack:false});
    assert.equal(a.writes.length,1);
});


test('offline charging configuration: explicit bounded delay, disabled by default and in manual mode',()=>{
    for (const [value,expected] of [[undefined,0],[0,0],[10,10],['10',10],[1440,1440],[-1,0],[1441,0],[2.5,0],[true,0],['',0],['invalid',0]]) {
        const c=normalizeConfig(config([{...row,offlineChargeMinutes:value}]));
        assert.equal(c.devices[0].charger.offlineChargeMinutes,expected);
        assert.equal(c.devices[0].charger.mode,'auto');
    }
    for (const mode of ['manual','off']) {
        const c=normalizeConfig(config([{...row,mode,offlineChargeMinutes:10}]));
        assert.equal(c.devices[0].charger.offlineChargeMinutes,0);
    }
});

test('offline charging: brief outage resets; prolonged failure only switches on once and respects confirmation',async()=>{
    let now=0;
    const a=new MockAdapter(), warnings=[], infos=[];
    a.log={warn:msg=>warnings.push(msg),info:msg=>infos.push(msg)};
    const c=new Charger(a,'Samsung',{...row,offlineChargeMinutes:10},undefined,()=>now);
    await c.init();
    assert.equal(a.value('offlineChargeMinutes'),10);
    await c.apply({offline:true,battery:99});
    assert.equal(a.value('status'),'offlineWaiting');
    now=599999;
    await c.apply({offline:true});
    assert.equal(a.writes.length,0);
    await c.apply({battery:50});
    now=600000;
    await c.apply({offline:true});
    now=1199999;
    await c.apply({offline:true});
    assert.equal(a.writes.length,0);
    now=1200000;
    await c.apply({offline:true,battery:99});
    assert.deepEqual(a.writes,[{id:socket,val:true,ack:false}]);
    assert.equal(a.value('offlineChargeActive'),true);
    assert.equal(a.value('power'),false);
    assert.equal(a.value('status'),'awaitingConfirmation');
    await c.apply({offline:true});
    assert.equal(a.value('power'),null);
    assert.equal(a.writes.length,1);
    a.foreign={val:true,ack:true};
    now+=60001;
    await c.apply({offline:true,battery:99});
    assert.equal(a.value('status'),'offlineCharging');
    assert.equal(a.value('power'),true);
    assert.equal(a.writes.length,1);
    assert.equal(warnings.length,1);
    await c.apply({battery:60});
    assert.equal(a.value('offlineChargeActive'),false);
    assert.equal(a.value('status'),'auto');
    assert.equal(a.writes.length,1);
    assert.equal(infos.length,1);
    await c.apply({battery:85});
    assert.deepEqual(a.writes[1],{id:socket,val:false,ack:false});
});

test('offline charging: invalid or unconfirmed plug, missing online battery, disabled rule and abort are safe',async()=>{
    let now=0;
    const a=new MockAdapter(), ctrl=new AbortController();
    const c=new Charger(a,'Samsung',{...row,offlineChargeMinutes:1},ctrl.signal,()=>now);
    await c.init();
    await c.apply();
    now=120000;
    await c.apply();
    assert.equal(a.writes.length,0);
    assert.equal(a.value('status'),'waitingForBattery');
    await c.apply({offline:true});
    now=180000;
    a.object={type:'state',common:{type:'number',write:true}};
    await c.apply({offline:true});
    assert.equal(a.value('status'),'invalidSwitch');
    a.object={type:'state',common:{type:'boolean',write:true}};
    a.foreign={val:false,ack:false};
    await c.apply({offline:true});
    assert.equal(a.value('status'),'awaitingConfirmation');
    assert.equal(a.writes.length,0);
    // Recovery with invalid battery data must not use a previous reading.
    a.foreign={val:true,ack:true};
    await c.apply({battery:NaN});
    assert.equal(a.value('offlineChargeActive'),false);
    assert.equal(a.value('status'),'waitingForBattery');
    a.foreign={val:false,ack:true};
    await c.apply({offline:true});
    now+=60000;
    ctrl.abort();
    await c.apply({offline:true});
    assert.equal(a.writes.length,0);
    const disabled=new Charger(a,'Samsung',{...row,offlineChargeMinutes:0},undefined,()=>now);
    await disabled.apply({offline:true});
    now+=86400000;
    await disabled.apply({offline:true});
    assert.equal(a.writes.length,0);
    const manual=new Charger(a,'Samsung',{...row,mode:'manual',offlineChargeMinutes:1},undefined,()=>now);
    await manual.apply({offline:true});
    now+=60000;
    await manual.apply({offline:true});
    assert.equal(a.writes.length,0);
});

test('manager offline charging: routes real failed polls to individual opt-in charger and resets after recovery',async t=>{
    const a=new MockAdapter();
    a.config=config([{...row,offlineChargeMinutes:1}]);
    let offline=false, now=0, battery=50;
    const m=new TabletManager(a,{driverFactory:d=>({
        commands:new Set(),
        async read(){
            if(d.id==='Teclast')return {'info.batteryLevel':20};
            if(offline)throw new Error('unreachable');
            return {'info.batteryLevel':battery};
        }
    })});
    await m.start();
    t.after(async()=>{if(!m.stopping)await m.stop();});
    m.devices.get('Samsung').charger.now=()=>now;
    await m.testConnections();
    offline=true;
    await m.testConnections();
    now=59999;
    await m.testConnections();
    assert.equal(a.writes.length,0);
    now=60000;
    await m.testConnections();
    assert.deepEqual(a.writes,[{id:socket,val:true,ack:false}]);
    assert.equal(a.states.get('Samsung.info.online').val,false);
    a.foreign={val:true,ack:true};
    offline=false;
    battery=90;
    await m.testConnections();
    assert.deepEqual(a.writes[1],{id:socket,val:false,ack:false});
    assert.equal(a.value('offlineChargeActive'),false);
    await m.stop();
    assert.equal(a.writes.length,2);
});
