'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { FullyDriver, normalizeInfo } = require('../lib/drivers/fully');
const { normalizeConfig } = require('../lib/config');

const base = {name:'Test Tablet',id:'Test-Tablet',driver:'fully',host:'192.0.2.10',port:2323,protocol:'http',api:'legacy',auth:'password',secret:'test &+? #'};
const info = {deviceModel:'Mock Tablet',batteryLevel:74,plugged:true,isScreenOn:true,screenBrightness:128,isInScreensaver:false,currentPage:'http://example.test/vis'};
function mock(data, calls = []) {
    return async (url, opts) => {
        calls.push({url,opts});
        return new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}});
    };
}
test('legacy API: encoded access credential and normalized state values',async()=>{
    const calls=[];
    const driver=new FullyDriver(base,{fetchImpl:mock(info,calls)});
    const result=await driver.read();
    assert.equal(calls[0].url.searchParams.get('cmd'),'deviceInfo');
    assert.equal(calls[0].url.searchParams.get('password'),base.secret);
    assert.equal(calls[0].opts.redirect,'error');
    assert.equal(result['info.batteryLevel'],74);
    assert.equal(result['info.plugged'],true);
    assert.equal(result['display.brightness'],50);
    assert.equal(result['display.power'],true);
    assert.equal(result['browser.url'],info.currentPage);
});
test('modern API: API token stays in header',async()=>{
    const calls=[];
    const driver=new FullyDriver({...base,api:'path',auth:'token'},{fetchImpl:mock(info,calls)});
    await driver.read();
    assert.equal(calls[0].url.pathname,'/getDeviceInfo');
    assert.equal(calls[0].url.searchParams.has('password'),false);
    assert.equal(calls[0].opts.headers.Authorization,'Bearer '+base.secret);
});
test('screen, brightness, screensaver and navigation commands',async()=>{
    const calls=[];
    const driver=new FullyDriver(base,{fetchImpl:mock({status:'OK'},calls)});
    await driver.execute('display.power',false);
    await driver.execute('display.brightness',50);
    await driver.execute('display.screensaver',true);
    await driver.execute('browser.url','https://example.test/vis?x=3&y=4');
    await driver.execute('browser.reload',true);
    await driver.execute('browser.foreground',true);
    await driver.execute('commands.speak','Hallo & guten Tag');
    assert.deepEqual(calls.map(c=>c.url.searchParams.get('cmd')),['screenOff','setStringSetting','startScreensaver','loadUrl','refreshTab','toForeground','textToSpeech']);
    assert.equal(calls[1].url.searchParams.get('key'),'screenBrightness');
    assert.equal(calls[1].url.searchParams.get('value'),'128');
    assert.equal(calls[3].url.searchParams.get('url'),'https://example.test/vis?x=3&y=4');
    assert.equal(calls[6].url.searchParams.get('text'),'Hallo & guten Tag');
});
test('invalid input is never transmitted',async()=>{
    const calls=[];
    const driver=new FullyDriver(base,{fetchImpl:mock({status:'OK'},calls)});
    await assert.rejects(driver.execute('display.brightness',101),/Invalid/);
    await assert.rejects(driver.execute('browser.url','javascript:alert(1)'),/Invalid/);
    await assert.rejects(driver.execute('browser.url','https://user:password@example.test'),/Invalid/);
    await assert.rejects(driver.execute('display.power','false'),/Invalid/);
    await assert.rejects(driver.execute('commands.unknown',true),/Unsupported/);
    assert.equal(calls.length,0);
});
test('authentication errors and response errors are sanitized',async()=>{
    const driver=new FullyDriver(base,{fetchImpl:mock({status:'Error',statustext:'leaked '+base.secret})});
    await assert.rejects(driver.read(),e=>e.message.includes('Fully rejected')&&!e.message.includes(base.secret));
    const broken=new FullyDriver(base,{fetchImpl:async()=>{throw new Error('URL contains '+base.secret)}});
    await assert.rejects(broken.read(),e=>!e.message.includes(base.secret));
    assert.throws(()=>normalizeInfo({status:'OK'}),/does not contain/);
});
test('missing telemetry is not fabricated',()=>{
    assert.deepEqual(normalizeInfo({deviceModel:'A',batteryLevel:null,screenBrightness:-1}),{'info.model':'A'});
});
test('configuration: multiple devices, duplicate names, disabled and invalid rows',()=>{
    const config=normalizeConfig({credential1:'secret',credential2:'secret two',pollSeconds:1,
        devices:[{name:'Teclast M50',host:'192.0.2.1',profile:'1'},
            {name:'Samsung',host:'tablet.local',port:2324,profile:'2',auth:'token'},
            {name:'Samsung',host:'tablet2.local'},
            {name:'Bad',host:'http://tablet.local'},
            {name:'Disabled',enabled:false,host:'192.0.2.3'},
            {name:'NoCred',host:'192.0.2.4',profile:'8'}]});
    assert.equal(config.pollMs,30000);
    assert.deepEqual(config.devices.map(d=>d.id),['Teclast-M50','Samsung']);
    assert.equal(config.devices[1].api,'path');
    assert.equal(config.devices[1].secret,'secret two');
    assert.equal(config.errors.length,3);
    assert.ok(config.errors.every(e=>!e.includes('secret')));
});
