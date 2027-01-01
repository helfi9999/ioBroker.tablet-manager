'use strict';

const { normalizeConfig } = require('./config');
const { createDriver } = require('./drivers');
const { DriverError } = require('./drivers/fully');
const { STATES, MOMENTARY, name, legacyMetadata } = require('./states');
const { collectPatches, currentSettings, settingsReport } = require('./tablet-settings');
const { Charger } = require('./charger');
const { DisplayRules } = require('./display-rules');
const { matchesVisRuntime, groupKey, subscription, subscriptionError } = require('./vis-refresh');

// Only internally constructed DriverErrors carry safe, controlled messages. Other
// exceptions can contain credentials or URLs, so report a fixed category only.
function operationError(error) {
    if(error instanceof DriverError)return error.message;
    if(error instanceof TypeError)return 'TypeError';
    if(error instanceof RangeError)return 'RangeError';
    if(error instanceof SyntaxError)return 'SyntaxError';
    return 'Unexpected internal error';
}

class TabletManager {
    constructor(adapter, { driverFactory = createDriver } = {}) {
        this.adapter = adapter;
        this.factory = driverFactory;
        this.devices = new Map();
        this.motionSensors = new Map();
        this.visSubscriptions = new Map();
        this.settingsSnapshots = new Map();
        this.controller = new AbortController();
        this.stopping = false;
    }

    async set(id, val) {
        await this.adapter.setStateAsync(id, {val, ack:true});
    }

    async markConnection() {
        await this.set('info.connection', [...this.devices.values()].some(d => d.online));
    }

    async createObjects(device, driver) {
        const a = this.adapter;
        await a.setObjectNotExistsAsync(device.id,{type:'device',common:{name:device.name},native:{}});
        for (const [channel,en,de] of [['info','Information','Information'],['display','Display','Bildschirm'],
            ['browser','Browser','Browser'],['commands','Commands','Befehle']]) {
            await a.setObjectNotExistsAsync(device.id+'.'+channel,{type:'channel',common:{name:name(en,de)},native:{}});
        }
        for (const [key,common] of Object.entries(STATES)) {
            if (driver.stateKeys && !driver.stateKeys.has(key)) continue;
            const spec = {...common};
            if (driver.stateKeys && spec.write && !driver.commands.has(key)) spec.write = false;
            if (spec.role === 'switch' && !spec.write) spec.role = 'indicator';
            if (device.driver === 'client' && key === 'display.brightness') spec.min = 1;
            // extendObject updates a previous driver's data point metadata when switching a device.
            if (typeof a.extendObjectAsync === 'function') await a.extendObjectAsync(device.id+'.'+key,{type:'state',common:spec,native:{}});
            else await a.setObjectNotExistsAsync(device.id+'.'+key,{type:'state',common:spec,native:{}});
            if (MOMENTARY.has(key)) await this.set(device.id+'.'+key, key === 'commands.speak' ? '' : false);
        }
        await this.set(device.id+'.info.online', false);
        await this.set(device.id+'.info.driver',device.driver);
        await this.set(device.id+'.info.lastError','');
        await this.set(device.id+'.info.commandResult','');
    }

    async start() {
        const config = normalizeConfig(this.adapter.config);
        this.config = config;
        this.settingsSnapshots.clear();
        await this.publishSettingsReport();
        for (const e of config.errors) this.adapter.log.warn(e);
        // Keep removed/disabled devices' data points for scripts, but never leave them online.
        if (typeof this.adapter.getAdapterObjectsAsync === 'function') {
            const objects = await this.adapter.getAdapterObjectsAsync();
            for (const key of Object.keys(objects || {})) {
                if (!key.startsWith(this.adapter.namespace+'.')) continue;
                const localId = key.slice(this.adapter.namespace.length+1);
                const obj = objects[key];
                if (typeof this.adapter.extendObjectAsync === 'function' && ['state','channel'].includes(obj?.type)) {
                    const metadata = legacyMetadata(obj.common);
                    if (Object.keys(metadata).length) await this.adapter.extendObjectAsync(localId,{common:metadata});
                }
                if (/^[A-Za-z0-9_-]+\.info\.(online|cameraActive)$/.test(localId)) await this.set(localId,false);
                if (/^[A-Za-z0-9_-]+\.info\.cameraStatus$/.test(localId)) await this.set(localId,'inactive');
                if (/^[A-Za-z0-9_-]+\.info\.camera(Brightness|Motion)$/.test(localId)) await this.set(localId,null);
                if (/^[A-Za-z0-9_-]+\.charger\.offlineChargeActive$/.test(localId)) await this.set(localId,false);
                if (/^[A-Za-z0-9_-]+\.charger\.power$/.test(localId)) await this.set(localId,null);
                if (/^[A-Za-z0-9_-]+\.charger\.status$/.test(localId)) await this.set(localId,'inactive');
                if (/^[A-Za-z0-9_-]+\.automation\.(brightnessStatus|motionStatus)$/.test(localId)) await this.set(localId,'inactive');
                if (/^[A-Za-z0-9_-]+\.automation\.(lux|relativeLight|brightnessTarget|motionDetected|idleSeconds)$/.test(localId)) await this.set(localId,null);
            }
        }
        await this.markConnection();
        for (const device of config.devices) {
            if (this.stopping) return;
            const driver = this.factory(device,{timeoutMs:config.timeoutMs,signal:this.controller.signal,
                onRetry:reason=>{if(!this.stopping)this.adapter.log.debug?.(device.id+': retry status read: '+reason);}});
            await this.createObjects(device,driver);
            const charger = new Charger(this.adapter, device.id, device.charger, this.controller.signal);
            await charger.init();
            const rules = new DisplayRules(this.adapter,device,driver,this.controller.signal);
            await rules.init();
            const runtime = {
                id:device.id, driver, charger, rules,
                sensorTimer:null, sensorQueued:false, sensorDirty:false,
                visRefresh:device.visRefresh&&driver.commands.has('browser.reload')?{...device.visRefresh,timer:null,queued:false,followUp:false,pending:false,dueAt:0,revision:0,retryAt:0,failed:false}:null,
                online:false, latest:new Map(), verified:new Map(), tail:Promise.resolve(), pending:0, timer:null,
            };
            this.devices.set(device.id,runtime);
            if(runtime.visRefresh) {
                const {id,path}=runtime.visRefresh;
                const key=groupKey(id,path);
                if(!this.visSubscriptions.has(key))this.visSubscriptions.set(key,{id,path,active:false,devices:new Set()});
                this.visSubscriptions.get(key).devices.add(runtime);
            }
            if (rules.motion.mode==='auto'&&rules.motion.source!=='camera') {
                const sensor=rules.motion.sensorId;
                if (!this.motionSensors.has(sensor)) this.motionSensors.set(sensor,new Set());
                this.motionSensors.get(sensor).add(runtime);
            }
        }
        this.adapter.subscribeStates('*');
        // Subscribe only to motion (ambient light uses the normal polling interval).
        for (const id of this.motionSensors.keys()) {
            try {
                if (typeof this.adapter.subscribeForeignStatesAsync==='function') await this.adapter.subscribeForeignStatesAsync(id);
                else if (typeof this.adapter.subscribeForeignStates==='function') this.adapter.subscribeForeignStates(id);
            } catch { this.adapter.log.warn('Motion subscription failed; using periodic polling'); }
        }
        for(const entry of this.visSubscriptions.values()) {
            try {
                await subscription(this.adapter,'subscribe',entry.id,entry.path);
                entry.active=true;
                this.adapter.log.info('VIS auto refresh monitoring: '+entry.id+'/'+entry.path);
            } catch(e) {this.adapter.log.warn('VIS auto refresh subscription failed: '+entry.id+'/'+entry.path+' | '+subscriptionError(e));}
        }
        // One independent polling loop per tablet. Commands and polling are serialized per device.
        for (const d of this.devices.values()) this.schedule(d,0);
        this.adapter.log.info('Tablet Manager ready: '+this.devices.size+' active device(s)');
    }

    enqueue(d,work,operation='internal operation') {
        const run = d.tail.then(() => this.stopping ? undefined : work());
        d.tail = run.catch(e => {if(!this.stopping)this.adapter.log.warn(d.id+': '+operation+' failed: '+operationError(e));});
        return run;
    }

    pollDelay(d) {
        const cameraMotion=d.rules.motion.mode==='auto'&&d.rules.motion.source==='camera';
        const cameraAvailable=d.online&&(d.latest.get('info.cameraActive')===true||['starting','warmingUp'].includes(d.latest.get('info.cameraStatus')));
        return cameraMotion&&cameraAvailable?Math.min(this.config.pollMs,this.config.cameraPollMs):this.config.pollMs;
    }

    schedule(d,delay) {
        if (this.stopping) return;
        d.timer = this.adapter.setTimeout(async () => {
            try { await this.enqueue(d,()=>this.poll(d),'status poll'); }
            catch { /* error already logged by enqueue */ }
            finally {
                this.schedule(d,this.pollDelay(d));
            }
        },delay);
    }

    requestMotionPoll(d) {
        if (this.stopping) return;
        d.sensorDirty=true;
        if (d.sensorQueued || d.sensorTimer!==null) return;
        // Coalesce noisy sensors and avoid unbounded queued remote requests.
        d.sensorTimer=this.adapter.setTimeout(async()=>{
            d.sensorTimer=null;
            if (this.stopping) return;
            d.sensorQueued=true;
            try {
                await this.enqueue(d,()=>{
                    d.sensorDirty=false;
                    return this.poll(d);
                },'motion poll');
            } catch { /* enqueue logs a sanitized warning */ }
            finally {
                d.sensorQueued=false;
                if (d.sensorDirty) this.requestMotionPoll(d);
            }
        },500);
    }

    fileChange(id,fileName,size) {
        if(this.stopping||typeof fileName!=='string'||!Number.isFinite(size)||size<=0)return;
        const entry=this.visSubscriptions.get(groupKey(id,fileName.replace(/^\/+/,'')));
        if(!entry?.active)return;
        for(const d of entry.devices) {
            const v=d.visRefresh;
            // Each save resets the quiet window. The newest pending version supersedes older ones.
            v.pending=true;
            v.revision++;
            v.retryAt=0;
            v.failed=false;
            v.dueAt=Date.now()+v.delayMs;
            this.armVisRefresh(d);
        }
    }

    armVisRefresh(d) {
        const v=d.visRefresh;
        if(this.stopping||!v?.pending)return;
        if (v.timer != null) this.adapter.clearTimeout(v.timer);
        // Timers and Date.now() may disagree by a millisecond or after a wall-clock
        // adjustment. Recheck the deadline instead of dropping an early callback.
        const wait=Math.max(1,Math.min(v.delayMs,v.dueAt-Date.now()));
        v.timer=this.adapter.setTimeout(()=>{
            v.timer=null;
            this.requestVisRefresh(d);
        },wait);
    }

    requestVisRefresh(d) {
        const v=d.visRefresh;
        if(this.stopping||!v?.pending)return;
        if(Date.now()<v.dueAt) {
            this.armVisRefresh(d);
            return;
        }
        if(Date.now()<v.retryAt)return;
        // A new save's timer can expire during an earlier queued device request.
        // Keep one follow-up flag instead of losing the timer or building a queue.
        if(v.queued){v.followUp=true;return;}
        v.queued=true;
        v.followUp=false;
        this.enqueue(d,()=>this.poll(d,{automation:false}),'VIS refresh poll').catch(()=>{}).finally(()=>{
            v.queued=false;
            const followUp=v.followUp;
            v.followUp=false;
            if(this.stopping||!v.pending)return;
            if(followUp||(!v.timer&&Date.now()<v.dueAt))this.armVisRefresh(d);
        });
    }

    async applyVisRefresh(d) {
        const v=d.visRefresh;
        if(this.stopping||!v?.pending)return;
        if(Date.now()<v.dueAt) {
            if(!v.timer)this.armVisRefresh(d);
            return;
        }
        if(Date.now()<v.retryAt)return;
        const revision=v.revision;
        const url=d.latest.get('browser.url');
        // If telemetry cannot tell us the current URL, leave the event pending for a later poll.
        if(typeof url!=='string'||!url)return;
        if(!matchesVisRuntime(url,v.project)) {
            v.pending=false;
            return;
        }
        try {
            await d.driver.execute('browser.reload',true);
            if(this.stopping)return;
            if(v.revision===revision){v.pending=false;v.failed=false;}
            this.adapter.log.info(d.id+': VIS auto refresh accepted ('+v.project+')');
        } catch {
            if(this.stopping||v.revision!==revision)return;
            if(!v.failed)this.adapter.log.warn(d.id+': VIS auto refresh failed; retry after 30 seconds');
            v.failed=true;
            v.retryAt=Date.now()+30000;
        }
    }

    async clearCamera(d,status) {
        if (!d.driver.stateKeys?.has('info.cameraActive')) return;
        for (const [key,val] of [['info.cameraActive',false],['info.cameraStatus',status],['info.cameraBrightness',null],['info.cameraMotion',null]]) {
            d.verified.delete(key);
            await this.set(d.id+'.'+key,val);
        }
    }

    async poll(d,{automation=true}={}) {
        let values;
        try {
            values = await d.driver.read();
        } catch (e) {
            if (this.stopping) return false;
            const reason=e instanceof DriverError?e.message:'Device request failed';
            if (d.online || !d.failed || d.lastFailure!==reason)
                this.adapter.log.warn(d.id+': tablet not reachable or API unavailable: '+reason);
            d.lastFailure=reason;
            d.online = false;
            d.failed = true;
            await this.clearCamera(d,'tabletOffline');
            await this.set(d.id+'.info.online',false);
            await this.set(d.id+'.info.lastError',reason);
            await this.markConnection();
            if (d.charger.config.mode !== 'off') await d.charger.apply({offline:true});
            if (d.rules.brightness.mode==='auto'||d.rules.motion.mode==='auto') await d.rules.reset('tabletOffline');
            return false;
        }
        if (this.stopping) return false;
        d.failed = false;
        d.lastFailure=null;
        d.latest = new Map();
        for (const [key,value] of Object.entries(values)) {
            const spec = STATES[key];
            if (!spec || (d.driver.stateKeys && !d.driver.stateKeys.has(key)) || MOMENTARY.has(key) || key === 'info.online' || key === 'info.lastError') continue;
            if (typeof value !== spec.type) continue;
            d.latest.set(key,value);
            d.verified.set(key,value);
            await this.set(d.id+'.'+key,value);
        }
        // Camera samples are only valid when the current API response explicitly reports
        // an active monitor. Never keep displaying yesterday's motion/light as a reading.
        if (d.driver.stateKeys?.has('info.cameraActive')) {
            if (d.latest.get('info.cameraActive')!==true) {
                await this.clearCamera(d,d.latest.get('info.cameraStatus')??'unsupported');
            } else {
                for (const key of ['info.cameraBrightness','info.cameraMotion']) {
                    if (!d.latest.has(key)) {
                        d.verified.delete(key);
                        await this.set(d.id+'.'+key,null);
                    }
                }
            }
        }
        if (!d.online) this.adapter.log.info(d.id+': tablet reachable');
        d.online = true;
        await this.set(d.id+'.info.online',true);
        await this.set(d.id+'.info.lastSeen',Date.now());
        await this.set(d.id+'.info.lastError','');
        await this.markConnection();
        if (d.charger.config.mode !== 'off') await d.charger.apply({battery:d.latest.get('info.batteryLevel')});
        if (automation) await d.rules.apply(d.latest);
        await this.applyVisRefresh(d);
        return true;
    }

    async stateChange(fullId, state) {
        if (this.stopping) return;
        const sensorDevices=this.motionSensors.get(fullId);
        if (sensorDevices) {
            // Even deleted or invalid states trigger a fresh validity check.
            for (const d of sensorDevices) this.requestMotionPoll(d);
            return;
        }
        if (!state || state.ack || !fullId.startsWith(this.adapter.namespace+'.')) return;
        const id = fullId.slice(this.adapter.namespace.length+1);
        const first = id.indexOf('.');
        if (first < 1) return;
        const d = this.devices.get(id.slice(0,first));
        const key = id.slice(first+1);
        if (!d) return;
        if (key === 'charger.power') {
            if (d.pending >= 20) return;
            d.pending++;
            try {
                await this.enqueue(d,()=>d.charger.apply({manual:state.val === undefined ? null : state.val}),'charger command');
            } finally { d.pending--; }
            return;
        }
        if (!STATES[key]?.write || !d.driver.commands.has(key)) return;
        if (d.pending >= 20) {
            await this.set(d.id+'.info.commandResult','Too many pending commands');
            await this.set(id,MOMENTARY.has(key) ? (key === 'commands.speak' ? '' : false) : (d.verified.get(key) ?? null));
            return;
        }
        d.pending++;
        try {
            await this.enqueue(d,async()=>{
                try {
                    if(key==='display.physicalSleepEnabled'){
                        const before=await d.driver.read();
                        if(before['info.physicalSleepRemoteAllowed']!==true||before['info.remoteSettingsAllowed']!==true)
                            throw new DriverError('Client 0.3.8 and separate local display-off permission required');
                    }
                    await d.driver.execute(key,state.val);
                    const online = await this.poll(d,{automation:false});
                    if (this.stopping) return;
                    const confirmed = d.latest.has(key) && online;
                    if (!MOMENTARY.has(key) && !confirmed) {
                        await this.set(id,d.verified.get(key) ?? null);
                        await this.set(d.id+'.info.commandResult',key+': sent; readback unavailable');
                    } else {
                        const changed = !MOMENTARY.has(key) && d.latest.get(key) !== state.val;
                        await this.set(d.id+'.info.commandResult',key+(changed ? ': accepted; current value differs (see data point)' : (online ? ': accepted' : ': sent; device info unavailable')));
                    }
                } catch (e) {
                    if (this.stopping) return;
                    if (!MOMENTARY.has(key)) await this.set(id,d.verified.get(key) ?? null);
                    await this.set(d.id+'.info.commandResult',key+': '+(e.name === 'DriverError' ? e.message : 'Command failed'));
                } finally {
                    if (!this.stopping && MOMENTARY.has(key)) await this.set(id,key === 'commands.speak' ? '' : false);
                }
            },'tablet command');
        } finally { d.pending--; }
    }

    diagnosticDevices() {
        if(this.stopping||!this.config)return [];
        return this.config.devices.filter(d=>d.driver==='client'&&this.devices.has(d.id))
            .map(d=>({value:d.id,label:d.name,noTranslation:true}));
    }

    async readDiagnostics(id) {
        if(this.stopping||!this.config)return {status:'notReady'};
        if(typeof id!=='string'||!this.config.devices.some(d=>d.id===id&&d.driver==='client'))
            return {status:'select'};
        const d=this.devices.get(id);
        if(!d||typeof d.driver.readDiagnostics!=='function')return {status:'notReady'};
        if(d.diagnosticsBusy||d.pending>=20)return {status:'busy'};
        d.diagnosticsBusy=true;
        try {
            const result=await this.enqueue(d,async()=>{
                try {
                    const history=await d.driver.readDiagnostics();
                    return this.stopping?{status:'notReady'}:{status:'ok',id,history};
                } catch(e) {
                    // No response text, URLs, credentials or diagnostic contents in adapter logs.
                    if(e instanceof DriverError&&e.message==='Client 0.3.10 or newer required')
                        return {status:'update'};
                    if(e instanceof DriverError&&e.message==='Client diagnosis denied; check local permission and token')
                        return {status:'denied'};
                    return {status:'failed'};
                }
            },'diagnostic read');
            return result??{status:'notReady'};
        } finally {d.diagnosticsBusy=false;}
    }

    async tabletSettings(apply=false) {
        if(this.stopping||!this.config)return 'Instanz nicht bereit.';
        if(this.settingsBusy)return 'Die Tablet-Einstellungen werden bereits bearbeitet.';
        this.settingsBusy=true;
        try {
            const devices=this.config.devices.filter(d=>d.driver==='client');
            if(!devices.length)return 'Keine aktiven Tablet Manager Clients vorhanden.';
            let patches=new Map();
            if(apply) {
                const parsed=collectPatches(this.adapter.config.tabletSettings,devices);
                if(parsed.errors.length)return 'Keine Änderungen: '+parsed.errors.join(' | ');
                patches=parsed.patches;
                if(!patches.size)return 'Keine Einstellungen zum Übertragen ausgewählt.';
            }
            const result=await Promise.all(devices.map(async device=>{
                const capture=(status,values)=>{
                    this.settingsSnapshots.set(device.id,{status,at:Date.now(),values});
                    return status;
                };
                const d=this.devices.get(device.id);
                if(!d)return device.id+': '+capture('Nicht bereit');
                try {
                    const status=await this.enqueue(d,async()=>{
                        const before=await d.driver.read();
                        if(this.stopping)return capture('Instanz wird beendet');
                        if(typeof before['info.remoteSettingsAllowed']!=='boolean')return capture('Client-Update erforderlich (ab 0.3.0)');
                        const current=currentSettings(before);
                        capture(before['info.remoteSettingsAllowed']?'Fernkonfiguration erlaubt':'Fernkonfiguration gesperrt',current);
                        if(apply&&patches.has(d.id)) {
                            if(!before['info.remoteSettingsAllowed'])return 'Fernkonfiguration in der App erst erlauben';
                            const requested=patches.get(d.id);
                            const changes=Object.fromEntries(Object.entries(requested).filter(([k,v])=>current[k]!==v));
                            if(Object.hasOwn(changes,'physicalSleepEnabled')&&before['info.physicalSleepRemoteAllowed']!==true)
                                return 'Client 0.3.8 und lokale Display-Aus-Fernkonfiguration erforderlich';
                            if(Object.keys(changes).length)await d.driver.applySettings(changes);
                            const after=Object.keys(changes).length?await d.driver.read():before;
                            const confirmed=currentSettings(after);
                            capture(after['info.remoteSettingsAllowed']===true?'Fernkonfiguration erlaubt':'Fernkonfiguration gesperrt',confirmed);
                            await this.publishTabletSettings(d,after);
                            if(!Object.entries(requested).every(([k,v])=>confirmed[k]===v))return 'Werte nicht vollständig bestätigt – bitte am Tablet prüfen';
                            return Object.keys(changes).length+' Änderung(en) bestätigt'+
                                (requested.autoStartEnabled===true&&after['info.autoStartMode']==='notificationBlocked'?' (Autostart: Benachrichtigung lokal erlauben)':'');
                        }
                        await this.publishTabletSettings(d,before);
                        return 'Aktuelle Werte ausgelesen; Fernkonfiguration '+(before['info.remoteSettingsAllowed']?'erlaubt':'gesperrt');
                    },apply?'remote settings apply':'remote settings read');
                    return d.id+': '+(status??capture('Instanz wird beendet'));
                } catch {
                    capture('Anfrage nicht bestätigt');
                    return d.id+': Anfrage nicht bestätigt – Verbindung, lokale Freigabe und geöffnete Einstellungsdialoge am Tablet prüfen';
                }
            }));
            if(!this.stopping)await this.publishSettingsReport();
            return result.join(' | ');
        } finally {this.settingsBusy=false;}
    }

    async publishSettingsReport() {
        await this.set('info.tabletSettingsView',settingsReport(this.config?.devices??[],this.settingsSnapshots));
    }

    async publishTabletSettings(d,values) {
        if(this.stopping)return;
        for(const [k,v] of Object.entries(currentSettings(values))) {
            await this.set(d.id+'.info.'+k,v);
        }
        if(typeof values['display.physicalSleepEnabled']==='boolean'){
            await this.set(d.id+'.display.physicalSleepEnabled',values['display.physicalSleepEnabled']);
            d.verified?.set('display.physicalSleepEnabled',values['display.physicalSleepEnabled']);
        }
        await this.set(d.id+'.info.remoteSettingsAllowed',values['info.remoteSettingsAllowed']);
    }

    async testConnections() {
        if (this.stopping || !this.devices.size) return 'No enabled tablets with a valid saved configuration.';
        const result = await Promise.all([...this.devices.values()].map(async d=>{
            try {
                const ok = await this.enqueue(d,()=>this.poll(d),'status poll');
                return d.id+': '+(ok ? 'Online' : 'Offline');
            } catch { return d.id+': Error'; }
        }));
        return result.join(' | ');
    }

    async stop() {
        this.stopping = true;
        this.controller.abort();
        for (const d of this.devices.values()) {
            if (d.timer != null) this.adapter.clearTimeout(d.timer);
            if (d.sensorTimer != null) this.adapter.clearTimeout(d.sensorTimer);
            if (d.visRefresh?.timer != null) this.adapter.clearTimeout(d.visRefresh?.timer);
        }
        for (const id of this.motionSensors.keys()) {
            try {
                if (typeof this.adapter.unsubscribeForeignStatesAsync==='function') await this.adapter.unsubscribeForeignStatesAsync(id);
                else if (typeof this.adapter.unsubscribeForeignStates==='function') this.adapter.unsubscribeForeignStates(id);
            } catch { /* adapter shutdown also removes subscriptions */ }
        }
        for(const entry of this.visSubscriptions.values()) {
            if(!entry.active)continue;
            try {await subscription(this.adapter,'unsubscribe',entry.id,entry.path);}catch(e) {this.adapter.log.warn('VIS auto refresh unsubscribe failed: '+entry.id+'/'+entry.path+' | '+subscriptionError(e));}
            entry.active=false;
        }
        await Promise.allSettled([...this.devices.values()].map(d=>d.tail));
        for (const d of this.devices.values()) {
            d.online = false;
            await this.set(d.id+'.info.online',false);
            await this.clearCamera(d,'inactive');
            await this.set(d.id+'.charger.offlineChargeActive',false);
            await this.set(d.id+'.charger.power',null);
            await this.set(d.id+'.charger.status','inactive');
            await d.rules.reset('inactive');
        }
        await this.markConnection();
        // Clear the last snapshot on a normal shutdown, so it is not shown as a fresh read.
        this.settingsSnapshots.clear();
        await this.set('info.tabletSettingsView','<p>Instanz gestoppt. Nach dem Start erneut auslesen.</p>');
    }
}
module.exports = { TabletManager };
