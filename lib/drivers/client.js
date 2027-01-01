'use strict';

const { DriverError } = require('./fully');
const { setTimeout: retryDelay } = require('node:timers/promises');

// Do not include arbitrary error text, addresses, headers, tokens or response bodies.
const SAFE_NETWORK_CODES = new Set(['ECONNREFUSED','ECONNRESET','EPIPE','ETIMEDOUT',
    'EHOSTUNREACH','ENETUNREACH','EAI_AGAIN','ENOTFOUND','UND_ERR_CONNECT_TIMEOUT',
    'UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET','UND_ERR_ABORTED']);
const RETRY_HTTP = new Set([408,500,502,503,504]);
class ClientRequestError extends DriverError {
    constructor(message,retryable=false) {
        super(message);
        this.retryable=retryable;
    }
}
function networkCode(error) {
    for(const code of [error?.cause?.code,error?.code]) {
        if(SAFE_NETWORK_CODES.has(code))return code;
    }
    return '';
}

const { validatePatch, validUrl } = require('../tablet-settings');
const COMMANDS = new Set(['display.physicalSleepEnabled','display.blank','display.brightness','browser.url','browser.reload','commands.speak','commands.refresh']);
const STATE_KEYS = new Set([
    'info.physicalSleepEnabled','info.physicalSleepRemoteAllowed','info.physicalSleepArmed','info.physicalSleepStatus','info.androidScreenTimeoutSeconds','display.physicalSleepEnabled',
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
    bool('info.physicalSleepEnabled',raw.physicalSleepEnabled);
    bool('info.physicalSleepRemoteAllowed',raw.physicalSleepRemoteAllowed);
    bool('info.physicalSleepArmed',raw.physicalSleepArmed);
    if(typeof raw.physicalSleepStatus==='string'&&raw.physicalSleepStatus.length<=256)
        str('info.physicalSleepStatus',raw.physicalSleepStatus);
    if(Number.isSafeInteger(raw.androidScreenTimeoutSeconds))
        number('info.androidScreenTimeoutSeconds',raw.androidScreenTimeoutSeconds,0,2147483647);
    // Older clients may report the enabled preference, but lack remote support.
    if(typeof raw.physicalSleepRemoteAllowed==='boolean')
        bool('display.physicalSleepEnabled',raw.physicalSleepEnabled);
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
    constructor(device,{timeoutMs=5000, signal, fetchImpl=globalThis.fetch, onRetry=()=>{}}={}) {
        this.device=device; this.timeoutMs=timeoutMs; this.signal=signal; this.fetch=fetchImpl;
        this.commands=COMMANDS; this.stateKeys=STATE_KEYS; this.onRetry=onRetry;
    }

    async request(path, payload, timeoutMs=this.timeoutMs, maxBytes=0) {
        const d=this.device;
        const url=new URL('http://'+d.host+':'+d.port+path);
        const headers={Accept:'application/json',Connection:'close',Authorization:'Bearer '+d.secret};
        const timeout=AbortSignal.timeout(timeoutMs);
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
                // Release the unread body instead of retaining a failed response socket.
                await response.body?.cancel().catch(()=>{});
                if(response.status===401 || response.status===403) throw new DriverError('Client API authentication denied');
                const status=response.status;
                throw new ClientRequestError('Client API HTTP '+status,RETRY_HTTP.has(status));
            }
            if(!maxBytes)return await response.json();
            // The diagnostic response is bounded independently of Content-Length.
            const reader=response.body?.getReader();
            if(!reader)throw new ClientRequestError('Client API missing response body');
            const chunks=[];
            let size=0;
            try {
                for(;;) {
                    const {done,value}=await reader.read();
                    if(done)break;
                    size+=value.byteLength;
                    if(size>maxBytes)throw new ClientRequestError('Client diagnosis response too large');
                    chunks.push(Buffer.from(value));
                }
            } finally {await reader.cancel().catch(()=>{});reader.releaseLock();}
            return JSON.parse(Buffer.concat(chunks,size).toString('utf8'));
        } catch(e) {
            if(e instanceof DriverError)throw e;
            if(this.signal?.aborted)throw new ClientRequestError('Client API request cancelled');
            if(timeout.aborted)throw new ClientRequestError('Client API request timed out',true);
            const code=networkCode(e);
            if(e instanceof SyntaxError)throw new ClientRequestError('Client API invalid JSON response');
            throw new ClientRequestError('Client API connection or response error'+(code?' ('+code+')':''),true);
        }
    }

    async read() {
        try {
            return normalizeInfo(await this.request('/api/status'));
        } catch(e) {
            // GET status is read-only. Never replay a command or retry authentication/invalid JSON.
            if(!(e instanceof ClientRequestError)||!e.retryable||this.signal?.aborted)throw e;
            this.onRetry(e.message);
            try { await retryDelay(350,undefined,{signal:this.signal}); }
            catch { throw new ClientRequestError('Client API request cancelled'); }
            if(this.signal?.aborted)throw new ClientRequestError('Client API request cancelled');
            return normalizeInfo(await this.request('/api/status',undefined,Math.min(this.timeoutMs,3000)));
        }
    }

    async readDiagnostics() {
        let response;
        try {
            response=await this.request('/api/diagnostics',undefined,this.timeoutMs,512*1024);
        } catch(e) {
            if(e instanceof DriverError&&e.message==='Client API HTTP 404')
                throw new DriverError('Client 0.3.10 or newer required');
            if(e instanceof DriverError&&e.message==='Client API authentication denied')
                throw new DriverError('Client diagnosis denied; check local permission and token');
            throw e;
        }
        const history=response?.history;
        if(response?.apiVersion!==1||typeof history!=='string'||history.length>66300||
            history.split('\n').length>300||history.split('\n').some(line=>line.length>220)||
            /[\x00-\x09\x0b-\x1f\x7f]/.test(history))
            throw new DriverError('Invalid Client diagnosis response');
        return history;
    }

    async applySettings(patch) {
        if(!validatePatch(patch))throw new DriverError('Invalid remote settings');
        const result=await this.request('/api/command',{command:'settings.apply',value:patch});
        if(result?.ok!==true)throw new DriverError('Tablet Manager Client rejected settings');
    }

    async execute(command,value) {
        if(!COMMANDS.has(command))throw new DriverError('Unsupported Client command');
        let valid=false;
        switch(command) {
            case 'display.physicalSleepEnabled':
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
        if(command==='display.physicalSleepEnabled')return this.applySettings({physicalSleepEnabled:value});
        const result=await this.request('/api/command',{command,value});
        if(result?.ok!==true)throw new DriverError('Tablet Manager Client rejected command');
    }
}
module.exports={ClientDriver,normalizeInfo};
