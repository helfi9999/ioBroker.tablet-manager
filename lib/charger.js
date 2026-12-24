'use strict';

const { name } = require('./states');

const isPercent = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
const percent = value => (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) && isPercent(Number(value)) && Number.isInteger(Number(value));
const off = () => ({mode:'off', switchId:'', min:25, max:80, offlineChargeMinutes:0});

function configureChargers(rows, devices, errors) {
    const byName = new Map(devices.map(d => [d.name, d]));
    const targets = new Map();
    const seen = new Set();
    const duplicates = new Set();
    for (const d of devices) d.charger = off();
    for (const [i,row] of (Array.isArray(rows) ? rows : []).entries()) {
        const d = byName.get(typeof row?.device === 'string' ? row.device.trim() : '');
        const warn = msg => errors.push('Charger row '+(i+1)+': '+msg);
        if (!d) { warn('no matching active tablet'); continue; }
        if (seen.has(d.id)) {
            duplicates.add(d.id);
            d.charger = off();
            warn('duplicate tablet; charging control disabled');
            continue;
        }
        seen.add(d.id);
        const mode = row.mode ?? 'off';
        if (mode === 'off') continue;
        if (!['auto','manual'].includes(mode)) { warn('invalid charging mode'); continue; }
        const switchId = typeof row.switchId === 'string' ? row.switchId.trim() : '';
        if (!/^[^.\s*]+\.\d+\.[^\s*]+$/.test(switchId) || /^(system|tablet-manager)\./.test(switchId)) {
            warn('select an external writable boolean switch'); continue;
        }
        const min = row.min ?? 25, max = row.max ?? 80;
        if (mode === 'auto' && (!percent(min) || !percent(max) || Number(min) >= Number(max))) {
            warn('battery thresholds must be whole percentages with min < max'); continue;
        }
        const delay = row.offlineChargeMinutes ?? 0;
        const validDelay = (typeof delay === 'number' || (typeof delay === 'string' && delay.trim() !== '')) &&
            Number.isInteger(Number(delay)) && Number(delay) >= 0 && Number(delay) <= 1440;
        if (mode === 'auto' && !validDelay) warn('invalid offline charging delay; offline charging disabled');
        d.charger = {mode, switchId, min:percent(min)?Number(min):25, max:percent(max)?Number(max):80,
            offlineChargeMinutes:mode==='auto'&&validDelay?Number(delay):0};
        if (!targets.has(switchId)) targets.set(switchId,[]);
        targets.get(switchId).push(d);
    }
    for (const list of targets.values()) {
        if (list.length > 1) {
            for (const d of list) d.charger = off();
            errors.push('Charger configuration: shared switch; charging control disabled for all affected tablets');
        }
    }
    for (const d of devices) if (duplicates.has(d.id)) d.charger = off();
}

function automaticTarget(battery, current, min, max) {
    if (!isPercent(battery) || typeof current !== 'boolean') return undefined;
    if (battery <= min && !current) return true;
    if (battery >= max && current) return false;
    return undefined;
}

const spec = (en,de,type,role,extra={}) => ({name:name(en,de),type,role,read:true,write:false,...extra});

class Charger {
    constructor(adapter, id, config, signal, now = () => performance.now()) {
        this.a = adapter;
        this.id = id;
        this.config = config;
        this.signal = signal;
        this.lastWrite = null;
        this.now = now;
        this.offlineSince = null;
        this.offlineChargeActive = false;
    }

    async set(key,val) {
        await this.a.setStateAsync(this.id+'.charger.'+key,{val,ack:true});
    }

    async init() {
        const a = this.a, c = this.config;
        await a.setObjectNotExistsAsync(this.id+'.charger',{type:'channel',common:{name:name('Charger','Ladegerät')},native:{}});
        for (const [key,common] of Object.entries({
            mode:spec('Mode','Betriebsart','string','text'),
            minBattery:spec('Switch on at or below','Einschalten bei oder unter','number','value',{unit:'%',min:0,max:100}),
            maxBattery:spec('Switch off at or above','Ausschalten bei oder über','number','value',{unit:'%',min:0,max:100}),
            offlineChargeMinutes:spec('Offline charging delay (0 = off)','Notladezeit bei Offline (0 = aus)','number','value',{unit:'min',min:0,max:1440}),
            offlineChargeActive:spec('Offline charging rule active','Notladeregel aktiv','boolean','indicator'),
            switchId:spec('Socket state ID','Steckdosen-Datenpunkt','string','text'),
            power:spec('Socket power (confirmed)','Steckdose (bestätigt)','boolean',c.mode==='manual'?'switch':'indicator',{write:c.mode==='manual'}),
            status:spec('Charging control status','Status der Ladesteuerung','string','text')
        })) {
            const id = this.id+'.charger.'+key;
            if (typeof a.extendObjectAsync === 'function') await a.extendObjectAsync(id,{type:'state',common,native:{}});
            else await a.setObjectNotExistsAsync(id,{type:'state',common,native:{}});
        }
        await this.set('mode',c.mode);
        await this.set('minBattery',c.min);
        await this.set('maxBattery',c.max);
        await this.set('switchId',c.switchId);
        await this.set('offlineChargeMinutes',c.offlineChargeMinutes??0);
        await this.set('offlineChargeActive',false);
        await this.set('power',null);
        await this.set('status',c.mode==='off'?'off':'waiting');
    }

    async readSwitch() {
        const obj = await this.a.getForeignObjectAsync(this.config.switchId);
        if (!obj || obj.type !== 'state' || obj.common?.type !== 'boolean' || obj.common?.write !== true || obj.common?.read === false) {
            return {status:'invalidSwitch', value:null};
        }
        const state = await this.a.getForeignStateAsync(this.config.switchId);
        if (!state || typeof state.val !== 'boolean' || (state.q ?? 0) !== 0) {
            return {status:'switchUnavailable', value:null};
        }
        if (state.ack !== true) return {status:'awaitingConfirmation', value:null};
        return {value:state.val};
    }

    // Only failed tablet requests start the countdown. A successful response resets it,
    // even if battery telemetry is invalid. No stored battery value is used.
    async updateOfflineRule(offline) {
        const c = this.config;
        if (c.mode !== 'auto' || !(c.offlineChargeMinutes > 0) || !offline) {
            this.offlineSince = null;
            if (this.offlineChargeActive) {
                this.offlineChargeActive = false;
                await this.set('offlineChargeActive',false);
                this.a.log.info(this.id+': tablet reachable; offline charging rule ended');
            }
            return;
        }
        const now = this.now();
        if (this.offlineSince === null) this.offlineSince = now;
        if (!this.offlineChargeActive && now-this.offlineSince >= c.offlineChargeMinutes*60000) {
            this.offlineChargeActive = true;
            await this.set('offlineChargeActive',true);
            this.a.log.warn(this.id+': prolonged tablet outage; offline charging rule active');
        }
    }

    async apply({battery, manual, offline = false} = {}) {
        if (this.signal?.aborted) return;
        const c = this.config;
        try {
            if (c.mode === 'off') {
                await this.set('power',null);
                await this.set('status','off');
                return;
            }
            if (manual === undefined) await this.updateOfflineRule(offline);
            const result = await this.readSwitch();
            await this.set('power',result.value);
            if (result.status) { await this.set('status',result.status); return; }
            const explicit = manual !== undefined;
            let target;
            if (explicit) {
                if (c.mode !== 'manual' || typeof manual !== 'boolean') {
                    await this.set('status','manualCommandRejected');
                    return;
                }
                target = manual === result.value ? undefined : manual;
            } else if (c.mode === 'auto') {
                if (offline && this.offlineChargeActive) {
                    // In a prolonged outage only switch ON. Resume threshold control
                    // after successful telemetry; never switch OFF using stale data.
                    target = result.value ? undefined : true;
                } else {
                    if (offline || !isPercent(battery)) {
                        await this.set('status',offline&&c.offlineChargeMinutes>0?'offlineWaiting':'waitingForBattery');
                        return;
                    }
                    target = automaticTarget(battery,result.value,c.min,c.max);
                }
            }
            if (target === undefined) {
                if (this.lastWrite?.value === result.value) this.lastWrite = null;
                await this.set('status',c.mode==='manual'?'manual':this.offlineChargeActive?'offlineCharging':'auto');
                return;
            }
            // Avoid repeatedly sending the same automatic request if a plug does not confirm it.
            if (!explicit && this.lastWrite?.value === target && Date.now()-this.lastWrite.time < 60000) {
                await this.set('status','awaitingConfirmation');
                return;
            }
            if (this.signal?.aborted) return;
            await this.a.setForeignStateAsync(c.switchId,{val:target,ack:false});
            this.lastWrite = {value:target,time:Date.now()};
            await this.set('status','awaitingConfirmation');
        } catch {
            // A charger failure must never mark an otherwise reachable tablet offline.
            await this.set('power',null);
            await this.set('status','switchError');
        }
    }
}
module.exports = {Charger, configureChargers, automaticTarget};
