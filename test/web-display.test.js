'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {normalizeInfo,ClientDriver}=require('../lib/drivers/client');
const {FullyDriver}=require('../lib/drivers/fully');
const {STATES}=require('../lib/states');
const base={apiVersion:1,model:'Samsung'};

test('VIS rendering diagnostics preserve native configured scaling and booleans',()=>{
    const r=normalizeInfo({...base,webZoomEnabled:true,webOverview:true,webWideViewport:true,webInitialScale:20,webTextZoom:100,webDesktopMode:true,webResetZoom:false,webPositionLock:true});
    assert.equal(r['info.webInitialScale'],20);
    assert.equal(r['info.webTextZoom'],100);
    assert.equal(r['info.webZoomEnabled'],true);
    assert.equal(r['info.webOverview'],true);
    assert.equal(r['info.webWideViewport'],true);
    assert.equal(r['info.webDesktopMode'],true);
    assert.equal(r['info.webResetZoom'],false);
    assert.equal(r['info.webPositionLock'],true);
    assert.equal(normalizeInfo({...base,webInitialScale:0})['info.webInitialScale'],0);
});
test('VIS rendering fields reject invalid values and are read-only, own-client only',()=>{
    const bad=normalizeInfo({...base,webInitialScale:9,webTextZoom:201,webZoomEnabled:1,webOverview:'true',webWideViewport:null,webDesktopMode:'false',webResetZoom:0,webPositionLock:'true'});
    const old=normalizeInfo(base),client=new ClientDriver({}),fully=new FullyDriver({});
    for(const key of ['info.webZoomEnabled','info.webOverview','info.webWideViewport','info.webInitialScale','info.webTextZoom','info.webDesktopMode','info.webResetZoom','info.webPositionLock']) {
        assert.equal(bad[key],undefined);
        assert.equal(old[key],undefined);
        assert.equal(STATES[key].write,false);
        assert.equal(client.stateKeys.has(key),true);
        assert.equal(client.commands.has(key),false);
        assert.equal(fully.stateKeys.has(key),false);
    }
    for(const v of [-10,9,301,100.5,'100'])assert.equal(normalizeInfo({...base,webInitialScale:v})['info.webInitialScale'],undefined);
    for(const v of [49,201,100.5,'100'])assert.equal(normalizeInfo({...base,webTextZoom:v})['info.webTextZoom'],undefined);
});
