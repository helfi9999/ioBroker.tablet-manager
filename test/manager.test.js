'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { TabletManager } = require('../lib/manager');
const { DriverError } = require('../lib/drivers/fully');
class MockAdapter {
    setTimeout(...args) { return setTimeout(...args); }
    clearTimeout(timer) { clearTimeout(timer); }
    constructor() {
        this.config={credential1:'secret',devices:[{name:'Tablet 1',host:'192.0.2.1'},{name:'Tablet 2',host:'192.0.2.2'}]};
        this.namespace='tablet-manager.0';
        this.states=new Map();this.objects=new Map();
        this.log={info(){},warn(){}};
    }
    async setStateAsync(id,state){this.states.set(id,state);}
    async setObjectNotExistsAsync(id,obj){this.objects.set(id,obj);}
    subscribeStates(){}
    async getAdapterObjectsAsync(){return {'tablet-manager.0.Removed.info.online':{}};}
}
test('manager: isolated tablet states, command handling, offline status and shutdown',async t=>{
    const a=new MockAdapter();
    let failTablet2=false;
    const powers=new Map([['Tablet-1',true],['Tablet-2',true]]);
    const m=new TabletManager(a,{driverFactory:d=>({
        commands:new Set(['display.power','commands.refresh']),
        async read(){
            if(failTablet2&&d.id==='Tablet-2')throw new DriverError('Offline');
            return {'display.power':powers.get(d.id),'info.batteryLevel':80};
        },
        async execute(cmd,val){if(cmd==='display.power')powers.set(d.id,val);}
    })});
    await m.start();
    t.after(async()=>{if(!m.stopping)await m.stop();});
    assert.equal(a.states.get('Removed.info.online').val,false);
    assert.ok(a.objects.has('Tablet-1.info.batteryLevel'));
    await m.testConnections();
    assert.equal(a.states.get('info.connection').val,true);
    await m.stateChange('tablet-manager.0.Tablet-1.display.power',{val:false,ack:false});
    assert.equal(a.states.get('Tablet-1.display.power').val,false);
    assert.equal(a.states.get('Tablet-2.display.power').val,true);
    await m.stateChange('tablet-manager.0.Tablet-1.display.power',{val:true,ack:true});
    assert.equal(powers.get('Tablet-1'),false);
    failTablet2=true;
    await m.testConnections();
    assert.equal(a.states.get('Tablet-2.info.online').val,false);
    assert.equal(a.states.get('Tablet-1.info.online').val,true);
    assert.equal(a.states.get('info.connection').val,true);
    await m.stop();
    assert.equal(a.states.get('info.connection').val,false);
    assert.equal(a.states.get('Tablet-1.info.online').val,false);
});
test('rejected command restores last confirmed value',async t=>{
    const a=new MockAdapter();
    const m=new TabletManager(a,{driverFactory:()=>({
        commands:new Set(['display.power']),
        async read(){return {'display.power':true};},
        async execute(){throw new DriverError('Invalid command value');}
    })});
    await m.start();
    t.after(()=>m.stop());
    await m.testConnections();
    await m.stateChange('tablet-manager.0.Tablet-1.display.power',{val:false,ack:false});
    assert.deepEqual(a.states.get('Tablet-1.display.power'),{val:true,ack:true});
    assert.match(a.states.get('Tablet-1.info.commandResult').val,/Invalid command/);
});

test('operation errors contain context and controlled details, never arbitrary exception text',async()=>{
 const a=new MockAdapter(), warnings=[];
 a.log.warn=msg=>warnings.push(msg);
 const m=new TabletManager(a);
 const d={id:'Tablet-1',tail:Promise.resolve()};
 await assert.rejects(m.enqueue(d,()=>{throw new DriverError('Client API HTTP 503');},'remote settings read'));
 await assert.rejects(m.enqueue(d,()=>{throw new TypeError('sensitive URL and token');},'status poll'));
 assert.deepEqual(warnings,[
    'Tablet-1: remote settings read failed: Client API HTTP 503',
    'Tablet-1: status poll failed: TypeError'
 ]);
 assert.equal(await m.enqueue(d,()=>17),17);
});
