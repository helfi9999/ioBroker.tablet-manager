'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {normalizeInfo,ClientDriver}=require('../lib/drivers/client');
const {FullyDriver}=require('../lib/drivers/fully');
const {STATES}=require('../lib/states');

test('startup preferences and actual fullscreen state are normalized independently',()=>{
    const r=normalizeInfo({apiVersion:1,model:'Samsung',autoStartEnabled:true,autoStartMode:'direct',fullscreenOnStart:true,fullscreen:false});
    assert.equal(r['info.autoStartEnabled'],true);
    assert.equal(r['info.autoStartMode'],'direct');
    assert.equal(r['info.fullscreenOnStart'],true);
    assert.equal(r['info.fullscreen'],false);
    for(const mode of ['off','notification','notificationBlocked']) {
        assert.equal(normalizeInfo({apiVersion:1,model:'A',autoStartMode:mode})['info.autoStartMode'],mode);
    }
});
test('startup fields absent or malformed are not fabricated; diagnostic states read-only and Client-only',()=>{
    const fields=['info.autoStartEnabled','info.autoStartMode','info.fullscreenOnStart','info.fullscreen'];
    const r=normalizeInfo({apiVersion:1,model:'Samsung',autoStartEnabled:'true',autoStartMode:'unknown',fullscreenOnStart:1,fullscreen:null});
    const old=normalizeInfo({apiVersion:1,model:'Old client'});
    const client=new ClientDriver({}), fully=new FullyDriver({});
    for(const key of fields) {
        assert.equal(r[key],undefined);
        assert.equal(old[key],undefined);
        assert.equal(STATES[key].write,false);
        assert.equal(client.stateKeys.has(key),true);
        assert.equal(client.commands.has(key),false);
        assert.equal(fully.stateKeys.has(key),false);
    }
});
