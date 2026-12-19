'use strict';

const { DriverError } = require('./fully');
const { validatePatch, validUrl } = require('../tablet-settings');
const COMMANDS = new Set(['display.blank','display.brightness','browser.url','browser.reload','commands.speak','commands.refresh']);
const STATE_KEYS = new Set([
    'info.remoteSettingsAllowed','info.startUrl','info.cameraSensitivity','info.online','info.driver','info.batteryLevel','info.plugged','info.batteryTemperature','info.model',
    'info.appVersion','info.visRecoveryEnabled','info.visRecoveryStatus','info.visRecoveryPending','info.visRecoveryLastReload','info.webZoomEnabled','info.webOverview','info.webWideViewport','info.webInitialScale','info.webTextZoom','info.webDesktopMode','info.webResetZoom','info.webPositionLock','info.latestAppVersion','info.updateAutoCheck','info.updateCheckStatus','info.updateAvailable','info.lastUpdateCheck','info.androidVersion','info.autoStartEnabled','info.autoStartMode','info.fullscreenOnStart','info.fullscreen','info.cameraActive','info.cameraStatus','info.cameraBrightness','info.cameraMotion','info.lastSeen','info.lastError','info.commandResult',
    'display.power','display.blank','display.brightness','browser.url','browser.reload','commands.speak','commands.refresh'
]);

function normalizeInfo(raw) {
    if (!raw || typeof raw !== 'object' || raw.apiVersion !== 1 || typeof raw.model !== 'string')
        throw new DriverError('Invalid Tablet Manager Client API response');
    const result = {};
    const number = (key,n,min,max) => {
        if(typeof n==='number' && Number.isFinite(n) && n>=min && n<=max)result[key]=n;
    };
    const bool = (key,v) => {if(typeof v==='boolean')result[key]=v;};
    const str = (key,v) => {if(typeof v==='string')result[key]=v;};
    str('info.model',raw.model);
    str('info.appVersion',raw.appVersion);
    bool('info.remoteSettingsAllowed',raw.remoteSettingsAllowed);
    if(raw.startUrl===''||validUrl(raw.startUrl))str('info.startUrl',raw.startUrl);
    if(Number.isInteger(raw.cameraSensitivity))number('info.cameraSensitivity',raw.cameraSensitivity,1,100);
    bool('info.visRecoveryEnabled',raw.visRecoveryEnabled);
    bool('info.visRecoveryPending',raw.visRecoveryPending);
    if(['off','idle','checking','waitingWifi','serverUnavailable','blocked','waitingRetry','reloading','reachable'].includes(raw.visRecoveryStatus))
        str('info.visRecoveryStatus',raw.visRecoveryStatus);
    if(Number.isSafeInteger(raw.visRecoveryLastReload)&&raw.visRecoveryLastReload>=0)
        number('info.visRecoveryLastReload',raw.visRecoveryLastReload,0,Number.MAX_SAFE_INTEGER);
    bool('info.webZoomEnabled',raw.webZoomEnabled);
    bool('info.webOverview',raw.webOverview);
    bool('info.webWideViewport',raw.webWideViewport);
    bool('info.webDesktopMode',raw.webDesktopMode);
    bool('info.webResetZoom',raw.webResetZoom);
    bool('info.webPositionLock',raw.webPositionLock);
    if(Number.isInteger(raw.webInitialScale)&&(raw.webInitialScale===0||(raw.webInitialScale>=10&&raw.webInitialScale<=300)))
        number('info.webInitialScale',raw.webInitialScale,0,300);
    if(Number.isInteger(raw.webTextZoom))
        number('info.webTextZoom',raw.webTextZoom,50,200);
    if(typeof raw.latestAppVersion==='string' && (raw.latestAppVersion==='' ||
        /^(?:0|[1-9]\d{0,8})\.(?:0|[1-9]\d{0,8})\.(?:0|[1-9]\d{0,8})$/.test(raw.latestAppVersion)))
        str('info.latestAppVersion',raw.latestAppVersion);
    bool('info.updateAutoCheck',raw.updateAutoCheck);
    if(['notChecked','checking','available','current','noRelease','error'].includes(raw.updateCheckStatus))
        str('info.updateCheckStatus',raw.updateCheckStatus);
    bool('info.updateAvailable',raw.updateAvailable);
    if(Number.isSafeInteger(raw.lastUpdateCheck)&&raw.lastUpdateCheck>=0)
        number('info.lastUpdateCheck',raw.lastUpdateCheck,0,Number.MAX_SAFE_INTEGER);
    str('info.androidVersion',raw.androidVersion);
    number('info.batteryLevel',raw.batteryLevel,0,100);
    number('info.batteryTemperature',raw.batteryTemperature,-30,100);
    bool('info.plugged',raw.plugged);
    bool('info.autoStartEnabled',raw.autoStartEnabled);
    if(['off','direct','notification','notificationBlocked'].includes(raw.autoStartMode))
        str('info.autoStartMode',raw.autoStartMode);
    bool('info.fullscreenOnStart',raw.fullscreenOnStart);
    bool('info.fullscreen',raw.fullscreen);
    bool('info.cameraActive',raw.cameraActive);
    str('info.cameraStatus',raw.cameraStatus);
    if(raw.cameraActive===true) {
        number('info.cameraBrightness',raw.cameraBrightness,0,100);
        bool('info.cameraMotion',raw.cameraMotion);
    }
    bool('display.power',raw.screenOn);
    bool('display.blank',raw.blanked);
    number('display.brightness',raw.brightness,1,100);
    str('browser.url',raw.url);
    return result;
}

class ClientDriver {
    constructor(device,{timeoutMs=5000, signal, fetchImpl=globalThis.fetch}={}) {
        this.device=device; this.timeoutMs=timeoutMs; this.signal=signal; this.fetch=fetchImpl;
        this.commands=COMMANDS; this.stateKeys=STATE_KEYS;
    }

    async request(path, payload) {
        const d=this.device;
        const url=new URL('http://'+d.host+':'+d.port+path);
        const headers={Accept:'application/json',Authorization:'Bearer '+d.secret};
        const timeout=AbortSignal.timeout(this.timeoutMs);
        const signal=this.signal?AbortSignal.any([timeout,this.signal]):timeout;
        const options={signal,redirect:'error',headers};
        if(payload!==undefined) {
            options.method='POST';
            headers['Content-Type']='application/json';
            options.body=JSON.stringify(payload);
        }
        try {
            const response=await this.fetch(url,options);
            if(!response.ok) {
                if(response.status===401 || response.status===403) throw new DriverError('Client API authentication denied');
                throw new DriverError('Client API HTTP '+response.status);
            }
            return await response.json();
        } catch(e) {
            if(e instanceof DriverError)throw e;
            if(signal.aborted)throw new DriverError('Client API request timed out or cancelled');
            throw new DriverError('Client API connection or response error');
        }
    }

    async read() { return normalizeInfo(await this.request('/api/status')); }

    async applySettings(patch) {
        if(!validatePatch(patch))throw new DriverError('Invalid remote settings');
        const result=await this.request('/api/command',{command:'settings.apply',value:patch});
        if(result?.ok!==true)throw new DriverError('Tablet Manager Client rejected settings');
    }

    async execute(command,value) {
        if(!COMMANDS.has(command))throw new DriverError('Unsupported Client command');
        let valid=false;
        switch(command) {
            case 'display.blank':valid=typeof value==='boolean';break;
            case 'display.brightness':valid=Number.isInteger(value)&&value>=1&&value<=100;break;
            case 'browser.url':{
                if(typeof value==='string' && value.length<=4096) {
                    try {
                        const u=new URL(value);
                        if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password) {
                            valid=true;value=u.href;
                        }
                    } catch {}
                }
                break;
            }
            case 'browser.reload':
            case 'commands.refresh':valid=value===true;break;
            case 'commands.speak':valid=typeof value==='string'&&value.trim().length>0&&value.length<=1000;break;
        }
        if(!valid)throw new DriverError('Invalid Client command value');
        if(command==='commands.refresh')return;
        const result=await this.request('/api/command',{command,value});
        if(result?.ok!==true)throw new DriverError('Tablet Manager Client rejected command');
    }
}
module.exports={ClientDriver,normalizeInfo};
