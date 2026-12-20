'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {normalizeConfig}=require('../lib/config');
const {matchesVisRuntime,subscription,subscriptionError}=require('../lib/vis-refresh');
const {TabletManager}=require('../lib/manager');
const {DriverError}=require('../lib/drivers/fully');

const config={
    credential1:'test-secret',
    devices:['Samsung','Teclast','Other','Disabled'].map((name,i)=>({name,host:'192.0.2.'+(i+1)})),
    visRefreshRules:[
        {device:'Samsung',enabled:true,instance:0,project:'main',delaySeconds:5},
        {device:'Teclast',enabled:true,instance:0,project:'main',delaySeconds:5},
        {device:'Other',enabled:true,instance:1,project:'other',delaySeconds:5},
        {device:'Disabled',enabled:false,instance:0,project:'main',delaySeconds:5},
    ]
};
const url='http://192.0.2.10:8082/vis-2/index.html?main#Fenster';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn,ms=5000) {
    const end=Date.now()+ms;
    while(!fn()&&Date.now()<end)await sleep(10);
    assert.ok(fn(),'timed out');
}

test('VIS refresh is optional, validated, no wildcard path and no duplicate assignment',()=>{
    const c=normalizeConfig(config);
    assert.deepEqual(c.devices[0].visRefresh,{id:'vis-2.0',path:'main/vis-views.json',project:'main',delayMs:5000});
    assert.equal(c.devices[3].visRefresh,null);
    assert.equal(normalizeConfig({...config,visRefreshRules:undefined}).devices[0].visRefresh,null);
    for(const bad of [{project:'*'},{project:'../main'},{instance:'0.*'},{delaySeconds:0},{delaySeconds:121},{enabled:'true'}]) {
        const r=normalizeConfig({...config,visRefreshRules:[{...config.visRefreshRules[0],...bad}]});
        assert.equal(r.devices[0].visRefresh,null);
    }
    const duplicate=normalizeConfig({...config,visRefreshRules:[config.visRefreshRules[0],config.visRefreshRules[0]]});
    assert.equal(duplicate.devices[0].visRefresh,null);
    assert.match(duplicate.errors[0],/duplicate/);
});

test('VIS runtime match supports ordinary VIS-2 URLs and excludes editor or other projects',()=>{
    assert.ok(matchesVisRuntime(url,'main'));
    assert.ok(matchesVisRuntime('http://host/vis-2/#main','main'));
    assert.ok(matchesVisRuntime('http://host/vis-2/?other#main','other'));
    assert.ok(matchesVisRuntime('https://host/vis-2/index.html?Wohn%20Zimmer#Home','Wohn Zimmer'));
    for(const bad of ['http://host/vis-2/?other#main','http://host/vis-2/edit.html?main','http://host/vis/index.html?main','http://host/','file:///vis-2/index.html?main','http://host/vis-2/?%ZZ',''])assert.equal(matchesVisRuntime(bad,'main'),false);
});

test('file subscription callback API receives an options object before its callback',async()=>{
    let called;
    const mock={
        subscribeForeignFiles(id,path,options,cb){assert.deepEqual(options,{});called=[id,path];cb();},
        unsubscribeForeignFiles(id,path,options,cb){assert.deepEqual(options,{});cb(new Error('fail'));}
    };
    await subscription(mock,'subscribe','vis-2.0','main/vis-views.json');
    assert.deepEqual(called,['vis-2.0','main/vis-views.json']);
    await assert.rejects(subscription(mock,'unsubscribe','vis-2.0','main/vis-views.json'),/fail/);
    await assert.rejects(subscription({},'subscribe','vis-2.0','main/vis-views.json'),/unavailable/);
});

test('file subscription Promise and Async APIs require a real options object on both calls',async()=>{
    for(const suffix of ['', 'Async']) {
        const calls=[];
        const mock={};
        for(const action of ['subscribe','unsubscribe']) {
            mock[action+'ForeignFiles'+suffix]=async(id,path,options)=>{
                if(!options||typeof options!=='object'||Array.isArray(options))
                    throw new Error('Parameter "options" needs to be a real object');
                assert.deepEqual(options,{});
                calls.push([action,id,path]);
            };
        }
        await subscription(mock,'subscribe','vis-2.0','main/vis-views.json');
        await subscription(mock,'unsubscribe','vis-2.0','main/vis-views.json');
        assert.deepEqual(calls,[
            ['subscribe','vis-2.0','main/vis-views.json'],
            ['unsubscribe','vis-2.0','main/vis-views.json']
        ]);
        mock['subscribeForeignFiles'+suffix]=async()=>{throw new Error('permission denied');};
        await assert.rejects(subscription(mock,'subscribe','vis-2.0','main/vis-views.json'),/permission denied/);
    }
});

test('subscription diagnostics preserve useful controller errors without credentials or log injection',()=>{
    assert.match(subscriptionError(new Error('Parameter "options" needs to be a real object')),/options/);
    assert.equal(subscriptionError(new Error('permission denied\nretry')),'permission denied retry');
    const error=subscriptionError(new Error('redis://user:pass@localhost password=private token: private2'));
    assert.ok(!error.includes('private')&&!error.includes('pass@'));
    assert.ok(subscriptionError('x'.repeat(500)).length<=200);
    assert.equal(subscriptionError({}),'unknown file subscription error');
});

function setup() {
    const subs=[],unsubs=[],commands=[],offline=new Set(),reject=new Set(),logs=[];
    const urls=new Map([['Samsung',url],['Teclast',url],['Other','http://host/vis-2/?other#Home'],['Disabled',url]]);
    const a={
        setTimeout, clearTimeout,
        namespace:'tablet-manager.0',config,
        log:{info:s=>logs.push(s),warn:s=>logs.push(s)},
        async setStateAsync(){},async setObjectNotExistsAsync(){},subscribeStates(){},
        async subscribeForeignFilesAsync(id,path,options){assert.deepEqual(options,{});subs.push([id,path]);},
        async unsubscribeForeignFilesAsync(id,path,options){assert.deepEqual(options,{});unsubs.push([id,path]);},
    };
    const m=new TabletManager(a,{driverFactory:d=>({
        commands:new Set(['browser.reload']),
        async read(){if(offline.has(d.id))throw new DriverError('Offline');return {'browser.url':urls.get(d.id)};},
        async execute(key,val){if(reject.has(d.id))throw new DriverError('Offline');commands.push([d.id,key,val]);}
    })});
    return {a,m,subs,unsubs,commands,offline,reject,urls,logs};
}

test('project saves debounce per tablet, deduplicate subscriptions, no reload of other tabs or ordinary state changes',async t=>{
    const {m,subs,unsubs,commands,urls}=setup();
    await m.start();
    t.after(async()=>{if(!m.stopping)await m.stop();});
    assert.deepEqual(subs,[['vis-2.0','main/vis-views.json'],['vis-2.1','other/vis-views.json']]);
    // Real debounce timer with shortened test interval.
    for(const d of m.devices.values())if(d.visRefresh)d.visRefresh.delayMs=70;
    await m.testConnections();
    m.fileChange('vis-2.0','main/img/test.png',10);
    m.fileChange('vis-2.0','other/vis-views.json',10);
    m.fileChange('vis-2.9','main/vis-views.json',10);
    m.fileChange('vis-2.0','main/vis-views.json',null);
    m.fileChange('vis-2.0','main/vis-views.json',0);
    await m.stateChange('some.0.state',{val:true,ack:true});
    assert.ok([...m.devices.values()].every(d=>!d.visRefresh?.pending));
    m.fileChange('vis-2.0','main/vis-views.json',100);
    // Same-size replacement is still a project-save event.
    const before=m.devices.get('Samsung').visRefresh.revision;
    m.fileChange('vis-2.0','/main/vis-views.json',100);
    assert.equal(m.devices.get('Samsung').visRefresh.revision,before+1);
    await m.testConnections();
    assert.equal(commands.length,0);
    await until(()=>commands.length>=2);
    assert.equal(commands.length,2);
    assert.deepEqual(commands.map(x=>x[0]).sort(),['Samsung','Teclast']);
    assert.ok(commands.every(([,k,v])=>k==='browser.reload'&&v===true));
    await m.testConnections();
    assert.equal(commands.length,2);
    urls.set('Teclast','http://host/vis-2/?other#Home');
    m.fileChange('vis-2.0','main/vis-views.json',101);
    await until(()=>commands.length>=3);
    assert.equal(commands.length,3);
    await m.testConnections();
    assert.equal(commands[2][0],'Samsung');
    m.fileChange('vis-2.1','other/vis-views.json',102);
    await until(()=>commands.length>=4);
    assert.equal(commands.length,4);
    assert.equal(commands[3][0],'Other');
    m.fileChange('vis-2.0','main/vis-views.json',103);
    await m.stop();
    await sleep(100);
    assert.equal(commands.length,4);
    assert.deepEqual(unsubs,subs);
});

test('an early VIS timer callback rearms rather than waiting for the ordinary polling interval',async t=>{
    const {m,commands}=setup();
    await m.start();
    t.after(()=>m.stop());
    await m.testConnections();
    const d=m.devices.get('Other'),v=d.visRefresh;
    v.delayMs=120;
    m.fileChange('vis-2.1','other/vis-views.json',100);
    // Simulate a Node timer firing before Date.now() reaches the quiet deadline.
    clearTimeout(v.timer);
    v.timer=null;
    v.dueAt=Date.now()+v.delayMs;
    m.requestVisRefresh(d);
    assert.ok(v.timer,'early callback must rearm');
    assert.equal(commands.length,0);
    await until(()=>commands.length>=1);
    assert.deepEqual(commands,[['Other','browser.reload',true]]);
    assert.equal(v.pending,false);
});

test('a save during an in-flight VIS reload gets one follow-up after the quiet window',async t=>{
    const {m,commands}=setup();
    await m.start();
    t.after(()=>m.stop());
    await m.testConnections();
    const d=m.devices.get('Other'),v=d.visRefresh;
    // Keep ordinary device polling from obscuring the event-driven path.
    clearTimeout(d.timer);
    let release,entered=false;
    const gate=new Promise(resolve=>{release=resolve;});
    const execute=d.driver.execute.bind(d.driver);
    let first=true;
    d.driver.execute=async(key,value)=>{
        if(first){first=false;entered=true;await gate;}
        await execute(key,value);
    };
    try {
        m.fileChange('vis-2.1','other/vis-views.json',100);
        clearTimeout(v.timer);v.timer=null;v.dueAt=Date.now()-1;
        m.requestVisRefresh(d);
        await until(()=>entered);
        // Second save's timer expires before the first reload finishes.
        m.fileChange('vis-2.1','other/vis-views.json',101);
        clearTimeout(v.timer);v.timer=null;v.dueAt=Date.now()-1;
        m.requestVisRefresh(d);
        assert.equal(v.followUp,true);
    } finally {release();}
    await until(()=>commands.length>=2);
    assert.deepEqual(commands,[['Other','browser.reload',true],['Other','browser.reload',true]]);
    assert.equal(v.pending,false);
    await m.testConnections();
    assert.equal(commands.length,2);
});

test('offline save retained until reachable; failed reload is rate-limited then retried',async t=>{
    const {m,commands,offline,reject}=setup();
    await m.start();
    t.after(()=>m.stop());
    const d=m.devices.get('Samsung');
    const v=d.visRefresh;
    offline.add('Samsung');
    m.fileChange('vis-2.0','main/vis-views.json',100);
    v.dueAt=Date.now()-1; // Simulate the quiet window having passed.
    await m.testConnections();
    assert.equal(v.pending,true);
    assert.equal(commands.length,0);
    offline.delete('Samsung');
    reject.add('Samsung');
    await m.testConnections();
    assert.equal(v.pending,true);
    assert.ok(v.retryAt>Date.now());
    reject.delete('Samsung');
    await m.testConnections();
    assert.equal(commands.length,0);
    v.retryAt=0;
    await m.testConnections();
    assert.deepEqual(commands,[['Samsung','browser.reload',true]]);
    assert.equal(v.pending,false);
});

test('subscription failure does not stop device polling or enable unsolicited refresh',async t=>{
    const {a,m,commands,logs}=setup();
    a.subscribeForeignFilesAsync=async()=>{throw new Error('inaccessible');};
    await m.start();
    t.after(()=>m.stop());
    await m.testConnections();
    assert.equal(m.devices.get('Samsung').online,true);
    m.fileChange('vis-2.0','main/vis-views.json',100);
    assert.equal(m.devices.get('Samsung').visRefresh.pending,false);
    assert.equal(commands.length,0);
    assert.ok(logs.some(s=>s.includes('subscription failed')&&s.includes('inaccessible')));
});
