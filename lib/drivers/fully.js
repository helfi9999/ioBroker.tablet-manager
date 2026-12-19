'use strict';

// The driver exposes normalized values and commands; ioBroker is not a dependency here.
const COMMANDS = new Set(['display.power','display.brightness','display.screensaver',
    'browser.url','browser.reload','browser.foreground','commands.speak','commands.refresh']);

class DriverError extends Error {
    constructor(message) {
        super(message);
        this.name = 'DriverError';
    }
}

function asBoolean(value) {
    if (value === true || value === 1 || value === 'true' || value === '1') return true;
    if (value === false || value === 0 || value === 'false' || value === '0') return false;
    return undefined;
}

function asNumber(value, min, max) {
    if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') return undefined;
    const n = Number(value);
    return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
}

function normalizeInfo(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new DriverError('Invalid device info');
    // Never mark an authentication/status-only response as online.
    if (!['deviceID','deviceModel','batteryLevel','isScreenOn','screenOn','appVersionName'].some(k => k in raw)) {
        throw new DriverError('Response does not contain Fully device information');
    }
    const brightness = asNumber(raw.screenBrightness, 0, 255);
    const values = {
        'info.batteryLevel': asNumber(raw.batteryLevel, 0, 100),
        'info.plugged': asBoolean(raw.plugged ?? raw.isPlugged),
        'info.model': typeof raw.deviceModel === 'string' ? raw.deviceModel : undefined,
        'info.appVersion': typeof raw.appVersionName === 'string' ? raw.appVersionName : undefined,
        'info.wifiSsid': typeof raw.wifiSSID === 'string' ? raw.wifiSSID : (typeof raw.ssid === 'string' ? raw.ssid : undefined),
        'display.power': asBoolean(raw.isScreenOn ?? raw.screenOn),
        'display.brightness': brightness === undefined ? undefined : Math.round(brightness * 100 / 255),
        'display.screensaver': asBoolean(raw.isInScreensaver),
        'browser.url': typeof raw.currentPage === 'string' ? raw.currentPage : (typeof raw.currentPageUrl === 'string' ? raw.currentPageUrl : undefined)
    };
    return Object.fromEntries(Object.entries(values).filter(([,v]) => v !== undefined));
}

class FullyDriver {
    constructor(device, { timeoutMs = 5000, signal, fetchImpl = globalThis.fetch } = {}) {
        this.device = device;
        this.timeoutMs = timeoutMs;
        this.signal = signal;
        this.fetch = fetchImpl;
        this.commands = COMMANDS;
        this.stateKeys = new Set(Object.keys(require('../states').STATES).filter(k => !k.startsWith('info.camera') && !k.startsWith('info.web') && !k.startsWith('info.visRecovery') && !['info.remoteSettingsAllowed','info.startUrl','display.blank','info.androidVersion','info.batteryTemperature','info.autoStartEnabled','info.autoStartMode','info.fullscreenOnStart','info.fullscreen','info.latestAppVersion','info.updateAutoCheck','info.updateCheckStatus','info.updateAvailable','info.lastUpdateCheck'].includes(k)));
    }

    async request(path, legacy = path, params = {}) {
        const d = this.device;
        const url = new URL(d.protocol + '://' + d.host + ':' + d.port + '/');
        if (d.api === 'path') url.pathname = '/' + path;
        else url.searchParams.set('cmd', legacy);
        url.searchParams.set('type', 'json');
        const headers = { Accept: 'application/json' };
        if (d.auth === 'token') headers.Authorization = 'Bearer ' + d.secret;
        else url.searchParams.set('password', d.secret);
        for (const [key, val] of Object.entries(params)) url.searchParams.set(key, String(val));
        const timeout = AbortSignal.timeout(this.timeoutMs);
        const signal = this.signal ? AbortSignal.any([this.signal, timeout]) : timeout;
        try {
            const response = await this.fetch(url, { signal, redirect: 'error', headers });
            if (!response.ok) {
                if (response.status === 401 || response.status === 403) throw new DriverError('Authentication or permission denied');
                throw new DriverError('HTTP ' + response.status);
            }
            const result = await response.json();
            if (!result || typeof result !== 'object' || Array.isArray(result)) throw new DriverError('Invalid API response');
            if (typeof result.status === 'string' && !['ok','success'].includes(result.status.toLowerCase())) {
                // Raw status text might echo credentials or private device details.
                throw new DriverError('Fully rejected the request (check password, PLUS license and permissions)');
            }
            return result;
        } catch (e) {
            if (e instanceof DriverError) throw e;
            if (signal.aborted) throw new DriverError('Request timed out or cancelled');
            throw new DriverError('Connection or response error');
        }
    }

    async read() {
        return normalizeInfo(await this.request('getDeviceInfo', 'deviceInfo'));
    }

    async execute(command, value) {
        switch (command) {
            case 'display.power':
                if (typeof value !== 'boolean') break;
                await this.request(value ? 'screenOn' : 'screenOff');
                return;
            case 'display.brightness':
                if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) break;
                await this.request('setStringSetting','setStringSetting',{key:'screenBrightness',value:Math.round(value * 255 / 100)});
                return;
            case 'display.screensaver':
                if (typeof value !== 'boolean') break;
                await this.request(value ? 'startScreensaver' : 'stopScreensaver');
                return;
            case 'browser.url': {
                if (typeof value !== 'string' || value.length > 4096) break;
                let target;
                try { target = new URL(value); } catch { break; }
                if (!['http:','https:'].includes(target.protocol) || target.username || target.password) break;
                await this.request('loadUrl','loadUrl',{url:target.href});
                return;
            }
            case 'browser.reload':
                if (value !== true) break;
                await this.request('refreshTab');
                return;
            case 'browser.foreground':
                if (value !== true) break;
                await this.request('toForeground');
                return;
            case 'commands.speak':
                if (typeof value !== 'string' || !value.trim() || value.length > 1000) break;
                await this.request('textToSpeech','textToSpeech',{text:value});
                return;
            case 'commands.refresh':
                if (value === true) return; // caller polls after every command
                break;
            default:
                throw new DriverError('Unsupported command');
        }
        throw new DriverError('Invalid command value');
    }
}
module.exports = { FullyDriver, DriverError, normalizeInfo };
