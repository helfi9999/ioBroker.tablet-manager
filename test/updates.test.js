'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {normalizeInfo,ClientDriver}=require('../lib/drivers/client');
const {FullyDriver}=require('../lib/drivers/fully');
const {STATES}=require('../lib/states');

const base={apiVersion:1,model:'Samsung',appVersion:'0.2.3'};
test('client update diagnostics distinguish installed and published versions',()=>{
    const r=normalizeInfo({...base,latestAppVersion:'0.2.10',updateAutoCheck:true,updateCheckStatus:'available',updateAvailable:true,lastUpdateCheck:1797691000000});
    assert.equal(r['info.appVersion'],'0.2.3');
    assert.equal(r['info.latestAppVersion'],'0.2.10');
    assert.equal(r['info.updateAutoCheck'],true);
    assert.equal(r['info.updateCheckStatus'],'available');
    assert.equal(r['info.updateAvailable'],true);
    assert.equal(r['info.lastUpdateCheck'],1797691000000);
});
test('unknown, pending or failed update check cannot be confused with a version',()=>{
    for(const status of ['notChecked','checking','noRelease','error']) {
        const r=normalizeInfo({...base,latestAppVersion:'',updateCheckStatus:status,updateAvailable:false,lastUpdateCheck:0,updateAutoCheck:false});
        assert.equal(r['info.latestAppVersion'],'');
        assert.equal(r['info.updateCheckStatus'],status);
        assert.equal(r['info.updateAvailable'],false);
    }
});
test('invalid update fields ignored; old clients unaffected; all update states read-only',()=>{
    const bad=normalizeInfo({...base,latestAppVersion:'v0.2.3',updateAutoCheck:1,updateCheckStatus:'wrong',updateAvailable:'true',lastUpdateCheck:-1});
    const old=normalizeInfo(base),client=new ClientDriver({}),fully=new FullyDriver({});
    for(const key of ['info.latestAppVersion','info.updateAutoCheck','info.updateCheckStatus','info.updateAvailable','info.lastUpdateCheck']) {
        assert.equal(bad[key],undefined);
        assert.equal(old[key],undefined);
        assert.equal(STATES[key].write,false);
        assert(client.stateKeys.has(key));
        assert(!client.commands.has(key));
        assert(!fully.stateKeys.has(key));
    }
});
