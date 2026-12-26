'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {collectPatches,validatePatch,settingsReport}=require('../lib/tablet-settings');
const {ClientDriver,normalizeInfo}=require('../lib/drivers/client');
const {TabletManager}=require('../lib/manager');
const token='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789token';
const devices=[{id:'Samsung',name:'Samsung',driver:'client'},{id:'Teclast',name:'Teclast',driver:'client'},{id:'Fully',name:'Fully',driver:'fully'}];
const row=(device,setting,value,enabled=true)=>({device,setting,value,enabled});

test('remote settings: explicit rows, typed values, exact device matches and no secret fields',()=>{
    const r=collectPatches([row('Samsung','webInitialScale','0'),row('Samsung','webPositionLock','Ein'),
        row('Teclast','cameraSensitivity','80'),row('Teclast','webTextZoom','100',false)],devices);
    assert.deepEqual(r.errors,[]);
    assert.deepEqual(r.patches.get('Samsung'),{webInitialScale:0,webPositionLock:true});
    assert.deepEqual(r.patches.get('Teclast'),{cameraSensitivity:80});
    assert.equal(r.patches.size,2);
    for(const bad of [
        row('Samsung','token','secret'),row('Samsung','remoteSettingsAllowed','Ein'),
        row('Samsung','cameraEnabled','Ein'),row('Samsung','apiEnabled','Ein'),
        row('Fully','webPositionLock','Ein'),row('samsung','webPositionLock','Ein'),
        row('Samsung','webInitialScale','9'),row('Samsung','webTextZoom','201'),
        row('Samsung','cameraSensitivity','1.5'),row('Samsung','webPositionLock','maybe'),
        row('Samsung','startUrl','file:///private'),row('Samsung','startUrl','http://user:pass@example.org')
    ])assert.equal(collectPatches([bad],devices).errors.length,1);
    assert.equal(collectPatches([row('Samsung','webInitialScale','70'),row('Samsung','webInitialScale','80')],devices).errors.length,1);
    assert.equal(validatePatch({webInitialScale:75,token:'secret'}),false);
    assert.equal(validatePatch({webInitialScale:'75'}),false);
    assert.equal(validatePatch({}),false);
    assert.equal(validatePatch(JSON.parse('{"__proto__":{}}')),false);
});

test('client settings status is strict and authenticated patch is never an ordinary state command',async()=>{
    const calls=[];
    const d=new ClientDriver({host:'example.test',port:8765,secret:token},{fetchImpl:async(u,o)=>{
        calls.push({u,o});
        return new Response('{"ok":true}');
    }});
    const v=normalizeInfo({apiVersion:1,model:'A',remoteSettingsAllowed:true,startUrl:'http://example.test/vis-2/#main',cameraSensitivity:55});
    assert.equal(v['info.remoteSettingsAllowed'],true);
    assert.equal(v['info.cameraSensitivity'],55);
    assert.equal(v['info.startUrl'],'http://example.test/vis-2/#main');
    const invalid=normalizeInfo({apiVersion:1,model:'A',remoteSettingsAllowed:'true',startUrl:'file:///test',cameraSensitivity:55.5});
    for(const key of ['info.remoteSettingsAllowed','info.startUrl','info.cameraSensitivity'])assert.equal(Object.hasOwn(invalid,key),false);
    await assert.rejects(d.applySettings({apiEnabled:true}),/Invalid/);
    await assert.rejects(d.execute('settings.apply',{webInitialScale:80}),/Unsupported/);
    assert.equal(calls.length,0);
    await d.applySettings({webInitialScale:80,webPositionLock:true});
    assert.equal(calls[0].u.pathname,'/api/command');
    assert.equal(calls[0].o.headers.Authorization,'Bearer '+token);
    assert.deepEqual(JSON.parse(calls[0].o.body),{command:'settings.apply',value:{webInitialScale:80,webPositionLock:true}});
});

test('manager settings: read first, skip offline and unapproved, apply only changed requested values, verify readback',async()=>{
    const writes=[], states=new Map(), statuses={
        Samsung:{'info.remoteSettingsAllowed':true,'info.webInitialScale':50,'info.webPositionLock':true,'info.cameraSensitivity':60,'info.startUrl':'http://example.org/vis-2/#main'},
        Teclast:{'info.remoteSettingsAllowed':false,'info.webInitialScale':25},
    };
    const adapter={config:{tabletSettings:[row('Samsung','webInitialScale','75'),row('Samsung','webPositionLock','Ein'),row('Teclast','webInitialScale','90')]},log:{warn(){}},async setStateAsync(id,s){states.set(id,s.val);}};
    const m=new TabletManager(adapter);
    m.config={devices};
    for(const d of devices.filter(d=>d.driver==='client'))m.devices.set(d.id,{id:d.id,tail:Promise.resolve(),driver:{
        async read(){if(statuses[d.id]===null)throw new Error('offline');return {...statuses[d.id]};},
        async applySettings(patch){writes.push([d.id,patch]);for(const [k,v] of Object.entries(patch))statuses[d.id]['info.'+k]=v;}
    }});
    assert.match(await m.tabletSettings(),/Aktuelle Werte/);
    assert.deepEqual(writes,[]);
    assert.equal(states.get('Samsung.info.startUrl'),'http://example.org/vis-2/#main');
    const firstReport=states.get('info.tabletSettingsView');
    assert.match(firstReport,/<table/);
    assert.match(firstReport,/Samsung/);
    assert.match(firstReport,/Teclast/);
    assert.match(firstReport,/50 %/);
    assert.match(firstReport,/25 %/);
    assert.match(firstReport,/Fernkonfiguration gesperrt/);
    assert.doesNotMatch(firstReport,/Fully/);
    assert.equal(adapter.config.tabletSettings[0].value,'75');
    assert.match(await m.tabletSettings(true),/Samsung: 1 Änderung\(en\) bestätigt.*Teclast: Fernkonfiguration/);
    assert.deepEqual(writes,[['Samsung',{webInitialScale:75}]]);
    assert.equal(states.get('Samsung.info.webInitialScale'),75);
    assert.match(states.get('info.tabletSettingsView'),/75 %/);
    assert.doesNotMatch(states.get('info.tabletSettingsView'),/>50 %</);
    assert.equal(statuses.Samsung['info.cameraSensitivity'],60);
    assert.match(await m.tabletSettings(true),/0 Änderung/);
    assert.equal(writes.length,1);
    adapter.config.tabletSettings.push(row('Samsung','token','secret'));
    assert.match(await m.tabletSettings(true),/Keine Änderungen/);
    assert.equal(writes.length,1);
    adapter.config.tabletSettings=[row('Teclast','webInitialScale','90')];
    statuses.Teclast=null;
    assert.match(await m.tabletSettings(true),/nicht bestätigt/);
    const failedReport=states.get('info.tabletSettingsView');
    assert.match(failedReport,/Anfrage nicht bestätigt/);
    assert.doesNotMatch(failedReport,/>25 %</);
    assert.match(failedReport,/>75 %</);
    assert.equal(writes.length,1);
    statuses.Teclast={'info.webInitialScale':25};
    assert.match(await m.tabletSettings(true),/Client-Update erforderlich/);
    assert.match(states.get('info.tabletSettingsView'),/Client-Update erforderlich/);
    assert.equal(writes.length,1);
    statuses.Teclast={'info.remoteSettingsAllowed':true,'info.webInitialScale':25};
    m.devices.get('Teclast').driver.applySettings=async()=>{};
    assert.match(await m.tabletSettings(true),/nicht vollständig bestätigt/);
    m.stopping=true;
    assert.match(await m.tabletSettings(true),/nicht bereit/);
});


test('settings overview uses read-only Admin state, escapes dynamic HTML and distinguishes unset values',()=>{
    const device={id:'evil',name:'<img src=x onerror=alert(1)>',driver:'client'};
    const overview=settingsReport([device],new Map([['evil',{
        status:'Fernkonfiguration erlaubt',at:1700000000000,
        values:{startUrl:'http://example.org/?x=<svg>&y=1',webInitialScale:0,webPositionLock:false,webZoomEnabled:true}
    }]]));
    assert.match(overview,/&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.match(overview,/&lt;svg&gt;&amp;y=1/);
    assert.doesNotMatch(overview,/<img|<svg|<script/);
    assert.match(overview,/0 % \(automatisch\)/);
    assert.match(overview,/>Aus</);
    assert.match(overview,/>Ein</);
    assert.match(overview,/>—</);
    assert.match(settingsReport([device],new Map()),/Noch nicht ausgelesen/);
    assert.match(settingsReport([],new Map()),/Keine aktiven/);
    const config=require('../admin/jsonConfig.json').items.tabletSettingsTab.items;
    const object=require('../io-package.json').instanceObjects.find(o=>o._id===config._currentSettings.oid);
    assert.equal(config._currentSettings.type,'state');
    assert.equal(config._currentSettings.control,'html');
    assert.equal(config._currentSettings.readOnly,true);
    assert.equal(object.common.write,false);
    assert.equal(object.common.read,true);
});

test('physical display-off: version-aware readback, typed setting and no remote permission or timeout changes',async()=>{
    const old=normalizeInfo({apiVersion:1,model:'A',physicalSleepEnabled:false,physicalSleepArmed:false});
    assert.equal(old['info.physicalSleepEnabled'],false);
    assert.equal(Object.hasOwn(old,'display.physicalSleepEnabled'),false);
    const v=normalizeInfo({apiVersion:1,model:'A',remoteSettingsAllowed:true,physicalSleepRemoteAllowed:true,
        physicalSleepEnabled:true,physicalSleepArmed:false,physicalSleepStatus:'Bereit',androidScreenTimeoutSeconds:15});
    assert.equal(v['display.physicalSleepEnabled'],true);
    assert.equal(v['info.physicalSleepRemoteAllowed'],true);
    assert.equal(v['info.androidScreenTimeoutSeconds'],15);
    const invalid=normalizeInfo({apiVersion:1,model:'A',physicalSleepRemoteAllowed:'true',
        physicalSleepEnabled:'true',androidScreenTimeoutSeconds:-1});
    assert.equal(Object.hasOwn(invalid,'display.physicalSleepEnabled'),false);
    assert.equal(Object.hasOwn(invalid,'info.androidScreenTimeoutSeconds'),false);
    assert.equal(validatePatch({physicalSleepEnabled:true}),true);
    assert.equal(validatePatch({physicalSleepEnabled:'true'}),false);
    for(const key of ['physicalSleepRemoteAllowed','physicalSleepArmed','androidScreenTimeoutSeconds'])
        assert.equal(validatePatch({[key]:true}),false);
    const calls=[];
    const d=new ClientDriver({host:'example.test',port:8765,secret:token},{fetchImpl:async(u,o)=>{
        calls.push({u,o});
        return new Response('{"ok":true}');
    }});
    await assert.rejects(d.execute('display.physicalSleepEnabled','true'),/Invalid/);
    await d.execute('display.physicalSleepEnabled',true);
    assert.deepEqual(JSON.parse(calls[0].o.body),{command:'settings.apply',value:{physicalSleepEnabled:true}});
    assert.equal(calls.length,1);
});

test('physical display-off: selected rows require a separate fresh permission, confirmed results include physical status',async()=>{
    const writes=[],states=new Map();
    const conf={config:{tabletSettings:[row('Teclast','physicalSleepEnabled','Ein')]},
        log:{warn(){}},async setStateAsync(id,s){states.set(id,s.val);}};
    const m=new TabletManager(conf);
    m.config={devices:[devices[1]]};
    const values={'info.remoteSettingsAllowed':true,'info.physicalSleepEnabled':false};
    m.devices.set('Teclast',{id:'Teclast',tail:Promise.resolve(),verified:new Map(),driver:{
        async read(){return {...values};},
        async applySettings(patch){writes.push(patch);values['info.physicalSleepEnabled']=patch.physicalSleepEnabled;
            values['display.physicalSleepEnabled']=patch.physicalSleepEnabled;}
    }});
    assert.match(await m.tabletSettings(true),/lokale Display-Aus-Fernkonfiguration erforderlich/);
    assert.equal(writes.length,0);
    values['info.physicalSleepRemoteAllowed']=false;
    assert.match(await m.tabletSettings(true),/lokale Display-Aus-Fernkonfiguration erforderlich/);
    assert.equal(writes.length,0);
    values['info.physicalSleepRemoteAllowed']=true;
    values['info.androidScreenTimeoutSeconds']=15;
    assert.match(await m.tabletSettings(true),/1 Änderung\(en\) bestätigt/);
    assert.deepEqual(writes,[{physicalSleepEnabled:true}]);
    assert.equal(states.get('Teclast.display.physicalSleepEnabled'),true);
    assert.equal(states.get('Teclast.info.androidScreenTimeoutSeconds'),15);
    assert.match(states.get('info.tabletSettingsView'),/15 s/);
    assert.match(await m.tabletSettings(true),/0 Änderung/);
    assert.equal(writes.length,1);
});

test('terminal display-off command: no write without both fresh permissions; acknowledged state is not a command',async()=>{
    const writes=[],states=new Map();
    const a={namespace:'tablet-manager.0',log:{warn(){}},async setStateAsync(id,s){states.set(id,s.val);}};
    const m=new TabletManager(a);
    const key='display.physicalSleepEnabled', id='tablet-manager.0.Teclast.'+key;
    const values={'info.remoteSettingsAllowed':true,'info.physicalSleepRemoteAllowed':false,[key]:false};
    const d={id:'Teclast',tail:Promise.resolve(),pending:0,verified:new Map([[key,false]]),latest:new Map(),
        driver:{commands:new Set([key]),async read(){return {...values};},async execute(k,v){writes.push([k,v]);values[k]=v;}}};
    m.devices.set(d.id,d);
    m.poll=async device=>{device.latest=new Map(Object.entries(values));await m.set(d.id+'.'+key,values[key]);return true;};
    await m.stateChange(id,{val:true,ack:false});
    assert.equal(writes.length,0);
    assert.equal(states.get('Teclast.'+key),false);
    assert.match(states.get('Teclast.info.commandResult'),/separate local/);
    values['info.physicalSleepRemoteAllowed']=true;
    values['info.remoteSettingsAllowed']=false;
    await m.stateChange(id,{val:true,ack:false});
    assert.equal(writes.length,0);
    values['info.remoteSettingsAllowed']=true;
    await m.stateChange(id,{val:true,ack:true});
    assert.equal(writes.length,0);
    await m.stateChange(id,{val:true,ack:false});
    assert.deepEqual(writes,[[key,true]]);
    assert.equal(states.get('Teclast.'+key),true);
    assert.match(states.get('Teclast.info.commandResult'),/accepted/);
});
