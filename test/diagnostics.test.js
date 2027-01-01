'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {ClientDriver}=require('../lib/drivers/client');
const {TabletManager}=require('../lib/manager');
const {diagnosticsView,isAdminSender}=require('../lib/diagnostics');
const {DriverError}=require('../lib/drivers/fully');
const device={id:'M50',name:'M50',driver:'client',host:'example.test',port:8765,secret:'token012345678901234567890123456789'};
test('diagnostic request is a bounded authenticated GET with no redirect or retry',async()=>{
    const calls=[];
    const d=new ClientDriver(device,{fetchImpl:async(u,o)=>{
        calls.push([u,o]);
        return new Response(JSON.stringify({apiVersion:1,history:'first\nsecond'}));
    }});
    assert.equal(await d.readDiagnostics(),'first\nsecond');
    assert.equal(calls.length,1);
    assert.equal(calls[0][0].pathname,'/api/diagnostics');
    assert.equal(calls[0][1].headers.Authorization,'Bearer '+device.secret);
    assert.equal(calls[0][1].method,undefined);
    assert.equal(calls[0][1].redirect,'error');
    for(const [status,pattern] of [[403,/denied/],[404,/0\.3\.10/],[500,/HTTP 500/]]) {
        let n=0;
        d.fetch=async()=>{n++;return new Response('private response body',{status});};
        await assert.rejects(d.readDiagnostics(),pattern);
        assert.equal(n,1);
    }
    for(const bad of [{apiVersion:2,history:'x'},{apiVersion:1,history:1},
        {apiVersion:1,history:'a'.repeat(221)},{apiVersion:1,history:Array(301).fill('x').join('\n')},
        {apiVersion:1,history:'a\u0000'},{apiVersion:1,history:'x'.repeat(600000)}]){
        d.fetch=async()=>new Response(JSON.stringify(bad));
        await assert.rejects(d.readDiagnostics(),/Invalid Client diagnosis|too large/);
    }
});
test('diagnostic manager: selected configured clients only, repeatable, no writes or log contents',async()=>{
    let requests=0, release;
    const m=new TabletManager({config:{},log:{warn(){throw Error('unexpected log');}},setStateAsync(){throw Error('unexpected persistence');}});
    m.config={devices:[device,{id:'Fully',name:'Fully',driver:'fully'}]};
    const runtime={id:'M50',tail:Promise.resolve(),pending:0,driver:{readDiagnostics:()=>{requests++;return new Promise(r=>{release=r;});}}};
    m.devices.set('M50',runtime);
    assert.deepEqual(m.diagnosticDevices(),[{value:'M50',label:'M50',noTranslation:true}]);
    for(const id of ['',null,'http://other','Fully']) assert.equal((await m.readDiagnostics(id)).status,'select');
    assert.equal(requests,0);
    const first=m.readDiagnostics('M50');
    await Promise.resolve();
    assert.equal((await m.readDiagnostics('M50')).status,'busy');
    release('example');
    assert.deepEqual(await first,{status:'ok',id:'M50',history:'example'});
    runtime.driver.readDiagnostics=async()=>{throw new DriverError('Client diagnosis denied; check local permission and token');};
    assert.equal((await m.readDiagnostics('M50')).status,'denied');
    runtime.driver.readDiagnostics=async()=>{throw new DriverError('Client 0.3.10 or newer required');};
    assert.equal((await m.readDiagnostics('M50')).status,'update');
    runtime.driver.readDiagnostics=async()=>{throw Error('private data');};
    assert.equal((await m.readDiagnostics('M50')).status,'failed');
    m.stopping=true;
    assert.equal((await m.readDiagnostics('M50')).status,'notReady');
});
test('diagnostic view escapes HTML and embeds only the exact requested UTF-8 text',()=>{
    const history='a <script>alert(1)</script> & " foo ä\nsecond';
    const html=diagnosticsView({status:'ok',id:'M50',history});
    assert.doesNotMatch(html,/<script>/);
    assert.match(html,/&lt;script&gt;/);
    assert.match(html,/download="tablet-manager-M50-diagnose.txt"/);
    const base64=html.match(/data:text\/plain;charset=utf-8;base64,([A-Za-z0-9+/=]+)"/)[1];
    assert.equal(Buffer.from(base64,'base64').toString('utf8'),history);
    assert.doesNotMatch(diagnosticsView({status:'ok',id:'../secret',history}),/download=/);
    assert.equal(isAdminSender('system.adapter.admin.0'),true);
    for(const s of ['system.adapter.javascript.0','admin.0','system.adapter.admin.1.bad','','system.adapter.web.0'])assert.equal(isAdminSender(s),false);
    const config=require('../admin/jsonConfig.json').items.diagnosticsTab.items;
    assert.equal(config._diagnosticDevice.type,'selectSendTo');
    assert.equal(config._diagnosticLog.type,'textSendTo');
    assert.deepEqual(config._diagnosticLog.alsoDependsOn,['_diagnosticDevice']);
});
