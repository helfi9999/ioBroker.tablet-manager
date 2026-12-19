'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {collectPatches,validatePatch}=require('../lib/tablet-settings');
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
    assert.match(await m.tabletSettings(true),/Samsung: 1 Änderung\(en\) bestätigt.*Teclast: Fernkonfiguration/);
    assert.deepEqual(writes,[['Samsung',{webInitialScale:75}]]);
    assert.equal(states.get('Samsung.info.webInitialScale'),75);
    assert.equal(statuses.Samsung['info.cameraSensitivity'],60);
    assert.match(await m.tabletSettings(true),/0 Änderung/);
    assert.equal(writes.length,1);
    adapter.config.tabletSettings.push(row('Samsung','token','secret'));
    assert.match(await m.tabletSettings(true),/Keine Änderungen/);
    assert.equal(writes.length,1);
    adapter.config.tabletSettings=[row('Teclast','webInitialScale','90')];
    statuses.Teclast=null;
    assert.match(await m.tabletSettings(true),/nicht bestätigt/);
    assert.equal(writes.length,1);
    statuses.Teclast={'info.webInitialScale':25};
    assert.match(await m.tabletSettings(true),/Client-Update erforderlich/);
    assert.equal(writes.length,1);
    statuses.Teclast={'info.remoteSettingsAllowed':true,'info.webInitialScale':25};
    m.devices.get('Teclast').driver.applySettings=async()=>{};
    assert.match(await m.tabletSettings(true),/nicht vollständig bestätigt/);
    m.stopping=true;
    assert.match(await m.tabletSettings(true),/nicht bereit/);
});
