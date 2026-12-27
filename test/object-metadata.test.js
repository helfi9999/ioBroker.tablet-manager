'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { STATES, legacyMetadata } = require('../lib/states');
const { TabletManager } = require('../lib/manager');
const { instanceObjects } = require('../io-package.json');
const languages = ['en','de','ru','pt','nl','fr','it','es','pl','uk','zh-cn'];

test('all built-in state definitions and static objects have eleven nonempty names',()=>{
    for (const common of [...Object.values(STATES),...instanceObjects.map(o=>o.common)]) {
        for (const lang of languages) assert.ok(common.name[lang]?.trim(),common.name.en+' '+lang);
    }
});
test('legacy metadata refresh preserves the write flag and existing translations',()=>{
    const old = {type:'boolean',name:{en:'Display power',de:'Bildschirm an/aus',fr:'Mon écran',it:''},role:'switch',write:false};
    const update=legacyMetadata(old);
    assert.equal(update.role,'indicator');
    assert.equal(update.name.fr,'Mon écran');
    for (const lang of languages) assert.ok(update.name[lang]?.trim());
    assert.equal(Object.hasOwn(update,'write'),false);
    assert.equal(old.role,'switch');
    assert.deepEqual(legacyMetadata({name:'User-defined device'}),{});
    assert.deepEqual(legacyMetadata({name:{en:'Unknown custom name',de:'Benutzername'}}),{});
    assert.deepEqual(legacyMetadata({type:'boolean',role:'switch',write:true}),{});
    assert.deepEqual(legacyMetadata({...old,...update}),{});
});
test('startup refreshes inactive legacy object metadata without writing its display value',async()=>{
    const updates=[], values=[];
    const adapter={
        config:{devices:[]},namespace:'tablet-manager.0',log:{info(){},warn(){}},
        async getAdapterObjectsAsync(){return {
            'tablet-manager.0.Removed.display.power':{type:'state',common:{type:'boolean',role:'switch',write:false,name:{en:'Display power',de:'Bildschirm an/aus'}}},
            'tablet-manager.0.Removed.browser.foreground':{type:'state',common:{name:{en:'Bring to foreground',de:'In den Vordergrund'},role:'button',write:true}},
            'other.0.unrelated':{type:'state',common:{name:{en:'Display power',de:'Bildschirm an/aus'}}},
        };},
        async extendObjectAsync(id,obj){updates.push([id,obj]);},
        async setStateAsync(id,state){values.push([id,state]);},
        subscribeStates(){},setTimeout,clearTimeout,
    };
    const m=new TabletManager(adapter);
    await m.start();
    try {
        assert.equal(updates.length,2);
        assert.equal(updates[0][0],'Removed.display.power');
        assert.equal(updates[0][1].common.role,'indicator');
        assert.equal(updates[1][0],'Removed.browser.foreground');
        assert.ok(updates[1][1].common.name['zh-cn']);
        assert.ok(!values.some(([id])=>id.includes('.display.power') || id.includes('.browser.foreground')));
    } finally {await m.stop();}
});
