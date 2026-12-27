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
 assert.equal(calls[0].o.headers.Connection,'close');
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
 assert.equal(objects.get('Client.display.power').common.role,'indicator');
 assert.equal(objects.get('Client.display.blank').common.write,true);
 assert.equal(objects.get('Client.display.brightness').common.min,1);
 assert.equal(objects.has('Client.display.screensaver'),false);
 assert.equal(objects.get('Fully.display.power').common.write,true);
 assert.equal(objects.get('Fully.display.power').common.role,'switch');
 for (const [id,obj] of objects) {
  if(obj.type==='device') continue;
  for(const lang of ['en','de','ru','pt','nl','fr','it','es','pl','uk','zh-cn'])
   assert.ok(obj.common.name[lang]?.trim(),id+' missing '+lang);
  if(obj.type==='state'&&obj.common.role==='switch') assert.equal(obj.common.write,true,id);
 }
 assert.equal(objects.has('Fully.display.blank'),false);
 assert.equal(states.get('Client.info.online').val,true);
 assert.equal(states.get('Fully.info.online').val,true);
});

test('transient client GET failure is retried once with a fresh request',async()=>{
 const calls=[], retries=[];
 const d=new ClientDriver(device,{onRetry:reason=>retries.push(reason),fetchImpl:async(u,o)=>{
    calls.push({u,o});
    if(calls.length===1)throw new TypeError('fetch failed '+token,{cause:{code:'ECONNRESET',message:token}});
    return new Response(JSON.stringify(info));
 }});
 assert.equal((await d.read())['info.model'],info.model);
 assert.equal(calls.length,2);
 assert.notEqual(calls[0].o.signal,calls[1].o.signal);
 assert.deepEqual(retries,['Client API connection or response error (ECONNRESET)']);
});
test('persistent client GET failure stops after two attempts and reports only a known code',async()=>{
 let count=0;
 const d=new ClientDriver(device,{fetchImpl:async()=>{
    count++;throw new Error(token,{cause:{code:'ECONNREFUSED',message:token}});
 }});
 await assert.rejects(d.read(),e=>e.message==='Client API connection or response error (ECONNREFUSED)'&&!e.message.includes(token));
 assert.equal(count,2);
});
test('client HTTP or network command failures never replay a POST',async()=>{
 for(const failure of [()=>new Response('error',{status:503}),()=>{throw new Error(token,{cause:{code:'UND_ERR_SOCKET'}});}]){
    let count=0;
    const d=new ClientDriver(device,{fetchImpl:async(u,o)=>{count++;assert.equal(o.method,'POST');return failure();}});
    await assert.rejects(d.execute('display.blank',true));
    assert.equal(count,1);
 }
});
test('authentication, malformed JSON and invalid status schema are never retried',async()=>{
 for(const failure of [()=>new Response('unauthorized',{status:401}),()=>new Response('not json'),()=>new Response('{"apiVersion":2}')]){
    let count=0;
    const d=new ClientDriver(device,{fetchImpl:async()=>{count++;return failure();}});
    await assert.rejects(d.read());
    assert.equal(count,1);
 }
});
test('abort during retry backoff cancels the second request',async()=>{
 let count=0;const controller=new AbortController();
 const d=new ClientDriver(device,{signal:controller.signal,onRetry:()=>controller.abort(),fetchImpl:async()=>{
    count++;throw new Error('test',{cause:{code:'ECONNRESET'}});
 }});
 await assert.rejects(d.read(),/cancelled/);
 assert.equal(count,1);
});
test('unknown network error details cannot be added to diagnostics',async()=>{
 const d=new ClientDriver(device,{fetchImpl:async()=>{throw new Error(token,{cause:{code:token}});}});
 await assert.rejects(d.read(),e=>e.message==='Client API connection or response error');
});

test('real HTTP status read recovers from a socket reset without reusing the connection',async t=>{
 const http=require('node:http');
 let requests=0;
 const connections=[];
 const server=http.createServer((request,response)=>{
    requests++;
    connections.push(request.headers.connection);
    if(requests===1){request.socket.destroy();return;}
    response.setHeader('Connection','close');
    response.end(JSON.stringify(info));
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
 const d=new ClientDriver({...device,host:'127.0.0.1',port:server.address().port});
 assert.equal((await d.read())['info.model'],info.model);
 assert.equal(requests,2);
 assert.deepEqual(connections,['close','close']);
});
test('HTTP 503 status is retried and an identical settings write is not replayed',async()=>{
 let reads=0,writes=0;
 const d=new ClientDriver(device,{fetchImpl:async(u,o)=>{
    if(o.method==='POST'){writes++;return new Response('unavailable',{status:503});}
    reads++;
    return reads===1?new Response('unavailable',{status:503}):new Response(JSON.stringify(info));
 }});
 assert.equal((await d.read())['info.model'],info.model);
 assert.equal(reads,2);
 await assert.rejects(d.applySettings({cameraSensitivity:80}),/HTTP 503/);
 assert.equal(writes,1);
});
