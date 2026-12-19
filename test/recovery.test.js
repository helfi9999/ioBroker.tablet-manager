'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {normalizeInfo,ClientDriver}=require('../lib/drivers/client');
const {FullyDriver}=require('../lib/drivers/fully');
const {STATES}=require('../lib/states');
const base={apiVersion:1,model:'Samsung'};

test('VIS recovery diagnostics: optional typed fields and exact status vocabulary',()=>{
    const r=normalizeInfo({...base,visRecoveryEnabled:true,visRecoveryStatus:'waitingWifi',visRecoveryPending:true,visRecoveryLastReload:123456});
    assert.equal(r['info.visRecoveryEnabled'],true);
    assert.equal(r['info.visRecoveryStatus'],'waitingWifi');
    assert.equal(r['info.visRecoveryPending'],true);
    assert.equal(r['info.visRecoveryLastReload'],123456);
    for(const status of ['off','idle','checking','waitingWifi','serverUnavailable','blocked','waitingRetry','reloading','reachable'])
        assert.equal(normalizeInfo({...base,visRecoveryStatus:status})['info.visRecoveryStatus'],status);
});

test('older clients and invalid recovery information not fabricated; all fields read-only',()=>{
    const old=normalizeInfo(base);
    const bad=normalizeInfo({...base,visRecoveryEnabled:'true',visRecoveryPending:1,visRecoveryStatus:'garbage',visRecoveryLastReload:-1});
    const client=new ClientDriver({}),fully=new FullyDriver({});
    for(const k of ['info.visRecoveryEnabled','info.visRecoveryStatus','info.visRecoveryPending','info.visRecoveryLastReload']) {
        assert.equal(old[k],undefined);
        assert.equal(bad[k],undefined);
        assert.equal(STATES[k].write,false);
        assert.equal(client.stateKeys.has(k),true);
        assert.equal(client.commands.has(k),false);
        assert.equal(fully.stateKeys.has(k),false);
    }
    for(const val of [1.2,'1',NaN,Infinity,-1,Number.MAX_SAFE_INTEGER+1])
        assert.equal(normalizeInfo({...base,visRecoveryLastReload:val})['info.visRecoveryLastReload'],undefined);
    assert.equal(normalizeInfo({...base,visRecoveryLastReload:0})['info.visRecoveryLastReload'],0);
});
