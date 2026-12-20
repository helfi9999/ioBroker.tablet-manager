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
    assert.deepEqual(c.devices[0].charger,{mode:'auto',switchId:socket,min:30,max:85});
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
