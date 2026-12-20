'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {ClientDriver,normalizeInfo}=require('../lib/drivers/client');
const {normalizeConfig}=require('../lib/config');
const {createDriver}=require('../lib/drivers');
const info={apiVersion:1,model:'SM-T555',appVersion:'0.1.0',androidVersion:'7.1.1',batteryLevel:74,batteryTemperature:31.2,plugged:false,brightness:45,blanked:true,screenOn:true,url:'http://example.test/vis'};
const token='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789token';
const device={id:'Samsung-client',driver:'client',host:'192.0.2.10',port:8765,secret:token};
test('client status: typed telemetry and distinct physical screen/blanking values',async()=>{
 const calls=[];const d=new ClientDriver(device,{fetchImpl:async(u,o)=>{calls.push({u,o});return new Response(JSON.stringify(info));}});
 const result=await d.read();
 assert.equal(calls[0].u.pathname,'/api/status');
 assert.equal(calls[0].o.headers.Authorization,'Bearer '+token);
 assert.equal(calls[0].o.redirect,'error');
 assert.equal(result['display.power'],true);
 assert.equal(result['display.blank'],true);
 assert.equal(result['info.batteryTemperature'],31.2);
 assert.equal(result['info.androidVersion'],'7.1.1');
 assert.equal(d.commands.has('display.power'),false);
 assert.equal(d.stateKeys.has('display.screensaver'),false);
});
test('client commands: authenticated POST with JSON and exact command values',async()=>{
 const calls=[];const d=new ClientDriver(device,{fetchImpl:async(u,o)=>{calls.push({u,o});return new Response('{"ok":true}');}});
 await d.execute('display.blank',false);
 await d.execute('display.brightness',45);
 await d.execute('browser.url','http://example.test/vis');
 await d.execute('commands.speak','Hallo');
 assert.equal(calls.length,4);
 assert.ok(calls.every(c=>c.u.pathname==='/api/command'&&c.o.method==='POST'&&c.o.headers.Authorization==='Bearer '+token));
 assert.deepEqual(JSON.parse(calls[1].o.body),{command:'display.brightness',value:45});
});
test('client rejects unsupported or invalid commands without sending',async()=>{
 let called=false;const d=new ClientDriver(device,{fetchImpl:async()=>{called=true;}});
 await assert.rejects(d.execute('display.power',false),/Unsupported/);
 await assert.rejects(d.execute('display.brightness',0),/Invalid/);
 await assert.rejects(d.execute('browser.url','file:///etc/passwd'),/Invalid/);
 assert.equal(called,false);
});
test('client wrong token and malformed responses safely fail',async()=>{
 const no=new ClientDriver(device,{fetchImpl:async()=>new Response('{"error":"'+token+'"}',{status:401})});
 await assert.rejects(no.read(),e=>e.message.includes('authentication')&&!e.message.includes(token));
 assert.throws(()=>normalizeInfo({apiVersion:2,model:'A'}),/Invalid/);
});
test('client configuration and factory preserve Fully and reject unsupported HTTPS',()=>{
 const cfg=normalizeConfig({credential1:token,devices:[{name:'client',driver:'client',host:'tablet.local'},{name:'fully',host:'tablet2.local'},{name:'bad',driver:'client',host:'tablet3.local',protocol:'https'}]});
 assert.equal(cfg.devices.length,2);
 assert.equal(cfg.devices[0].port,8765);
 assert.equal(cfg.devices[1].port,2323);
 assert.equal(cfg.devices[0].auth,'token');
 assert.equal(cfg.errors.length,1);
 assert.ok(createDriver(cfg.devices[0]) instanceof ClientDriver);
});
test('manager publishes Client-only commands and read-only physical display; Fully unchanged',async t=>{
 const {TabletManager}=require('../lib/manager');
 const objects=new Map(), states=new Map();
 const adapter={
    setTimeout, clearTimeout,
  namespace:'tablet-manager.0',
  config:{credential1:token,devices:[{name:'Client',driver:'client',host:'192.0.2.5'},{name:'Fully',driver:'fully',host:'192.0.2.6'}]},
  log:{info(){},warn(){}},
  async setObjectNotExistsAsync(id,o){objects.set(id,o);},
  async extendObjectAsync(id,o){objects.set(id,o);},
  async setStateAsync(id,s){states.set(id,s);},
  subscribeStates(){}
 };
 const m=new TabletManager(adapter,{driverFactory:(d,o)=>createDriver(d,{...o,fetchImpl:async()=>new Response(JSON.stringify(d.driver==='client'?info:{deviceModel:'Fully test',isScreenOn:true}))})});
 await m.start();
 t.after(()=>m.stop());
 await m.testConnections();
 assert.equal(objects.get('Client.display.power').common.write,false);
 assert.equal(objects.get('Client.display.blank').common.write,true);
 assert.equal(objects.get('Client.display.brightness').common.min,1);
 assert.equal(objects.has('Client.display.screensaver'),false);
 assert.equal(objects.get('Fully.display.power').common.write,true);
 assert.equal(objects.has('Fully.display.blank'),false);
 assert.equal(states.get('Client.info.online').val,true);
 assert.equal(states.get('Fully.info.online').val,true);
});
