'use strict';

const {name} = require('./states');

const integer = (v,min,max) => (
    (typeof v==='number' || (typeof v==='string' && v.trim()!=='')) &&
    Number.isInteger(Number(v)) && Number(v)>=min && Number(v)<=max
);
const sensorId = v => typeof v==='string' && /^[^.\s*?]+\.\d+\.[^\s*?]+$/.test(v.trim()) &&
    !/^(system|tablet-manager)\./.test(v.trim());
const manual = () => ({mode:'manual'});

function configureDisplayRules(config,devices,errors) {
    const byName=new Map(devices.map(d=>[d.name,d]));
    for (const d of devices) {
        d.brightnessRule=manual();
        d.motionRule=manual();
    }
    const configure=(rows,kind,parse)=>{
        const seen=new Set();
        for (const [i,row] of (Array.isArray(rows)?rows:[]).entries()) {
            const d=byName.get(typeof row?.device==='string'?row.device.trim():'');
            const warn=msg=>errors.push(kind+' row '+(i+1)+': '+msg);
            if (!d) {warn('no matching active tablet');continue;}
            if (seen.has(d.id)) {
                d[kind]=manual();
                warn('duplicate tablet; automation disabled');
                continue;
            }
            seen.add(d.id);
            if ((row.mode??'manual')==='manual') continue;
            if (row.mode!=='auto') {warn('invalid mode');continue;}
            const source=row.source??'external';
            if (!['external','camera'].includes(source)) {warn('invalid sensor source');continue;}
            if (source==='camera'&&d.driver!=='client') {warn('front camera requires Tablet Manager Client');continue;}
            if (source==='external'&&!sensorId(row.sensorId)) {warn('select an external sensor state');continue;}
            const rule=parse(row,d,source);
            if (!rule) {warn('invalid settings; automation disabled');continue;}
            d[kind]={mode:'auto',source,sensorId:source==='external'?row.sensorId.trim():'',...rule};
        }
    };
    configure(config.brightnessRules,'brightnessRule',(row,d,source)=>{
        const {lowLux=30,highLux=source==='camera'?60:100,darkBrightness=20,lightBrightness=80}=row;
        const max=source==='camera'?100:1000000;
        // A nonzero minimum keeps the app visible and is accepted by both drivers.
        if (!integer(lowLux,0,max-1)||!integer(highLux,1,max)||Number(lowLux)>=Number(highLux)||
            !integer(darkBrightness,1,100)||!integer(lightBrightness,1,100)||Number(darkBrightness)>Number(lightBrightness)) return;
        return {lowLux:Number(lowLux),highLux:Number(highLux),darkBrightness:Number(darkBrightness),lightBrightness:Number(lightBrightness)};
    });
    configure(config.motionRules,'motionRule',(row,d,source)=>{
        const {delaySeconds=60,invert=false}=row;
        if (!integer(delaySeconds,10,86400)||typeof invert!=='boolean') return;
        return {delaySeconds:Number(delaySeconds),invert:source==='external'&&invert};
    });
}

const validLux=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1000000;
const validBrightness=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100;

function brightnessTarget(lux,previous,rule) {
    if (!validLux(lux)) return undefined;
    if (lux<=rule.lowLux) return rule.darkBrightness;
    if (lux>=rule.highLux) return rule.lightBrightness;
    return previous;
}

const spec=(en,de,type,role,extra={})=>({name:name(en,de),type,role,read:true,write:false,...extra});
const RULE_STATES={
    brightnessMode:spec('Brightness mode','Helligkeit Betriebsart','string','text'),
    lux:spec('Ambient light','Umgebungshelligkeit','number','value.brightness',{unit:'lx',min:0}),
    relativeLight:spec('Camera relative brightness','Relative Kamerahelligkeit','number','value.brightness',{unit:'%',min:0,max:100}),
    brightnessSource:spec('Brightness source','Helligkeitsquelle','string','text'),
    motionSource:spec('Motion source','Bewegungsquelle','string','text'),
    brightnessTarget:spec('Automatic brightness target','Automatische Sollhelligkeit','number','value.dimmer',{unit:'%',min:1,max:100}),
    brightnessStatus:spec('Brightness status','Helligkeitsstatus','string','text'),
    motionMode:spec('Motion mode','Bewegung Betriebsart','string','text'),
    motionDetected:spec('Motion detected','Bewegung erkannt','boolean','sensor.motion'),
    idleSeconds:spec('Elapsed idle time','Zeit ohne Bewegung','number','value.interval',{unit:'s',min:0}),
    motionStatus:spec('Motion status','Bewegungsstatus','string','text')
};

class DisplayRules {
    constructor(adapter,device,driver,signal,now=()=>Date.now()) {
        this.a=adapter;
        this.id=device.id;
        this.driver=driver;
        this.brightness=device.brightnessRule;
        this.motion=device.motionRule;
        this.blankKey=device.driver==='client'?'display.blank':'display.screensaver';
        this.signal=signal;
        this.now=now;
        this.target=undefined;
        this.idleSince=null;
        this.blankConfirmed=false;
        this.requests=new Map();
    }
    async set(key,val) {
        await this.a.setStateAsync(this.id+'.automation.'+key,{val,ack:true});
    }
    async init() {
        await this.a.setObjectNotExistsAsync(this.id+'.automation',{type:'channel',common:{name:name('Display automation','Bildschirm-Automatik')},native:{}});
        for (const [key,common] of Object.entries(RULE_STATES)) {
            const id=this.id+'.automation.'+key;
            const obj={type:'state',common,native:{}};
            if (typeof this.a.extendObjectAsync==='function') await this.a.extendObjectAsync(id,obj);
            else await this.a.setObjectNotExistsAsync(id,obj);
        }
        await this.set('brightnessMode',this.brightness.mode);
        await this.set('motionMode',this.motion.mode);
        await this.set('brightnessSource',this.brightness.mode==='auto'?(this.brightness.source??'external'):'none');
        await this.set('motionSource',this.motion.mode==='auto'?(this.motion.source??'external'):'none');
        await this.reset('waiting');
    }
    async reset(status) {
        this.target=undefined;
        this.idleSince=null;
        this.blankConfirmed=false;
        this.requests.clear();
        await this.set('lux',null);
        await this.set('relativeLight',null);
        await this.set('brightnessTarget',null);
        await this.set('motionDetected',null);
        await this.set('idleSeconds',null);
        await this.set('brightnessStatus',this.brightness.mode==='auto'?status:'manual');
        await this.set('motionStatus',this.motion.mode==='auto'?status:'manual');
    }
    async readSensor(id,type) {
        const obj=await this.a.getForeignObjectAsync(id);
        if (!obj||obj.type!=='state'||obj.common?.read===false||obj.common?.type!==type) return undefined;
        const s=await this.a.getForeignStateAsync(id);
        if (!s||s.ack!==true||(s.q??0)!==0||typeof s.val!==type) return undefined;
        return s.val;
    }
    async command(key,desired,current) {
        if (this.signal?.aborted) return 'inactive';
        if (!this.driver.commands.has(key)) return 'unsupported';
        if (current===undefined) return 'waitingForReadback';
        if (desired===current) {
            this.requests.delete(key);
            return 'auto';
        }
        const previous=this.requests.get(key);
        if (previous?.desired===desired && this.now()-previous.at<60000) return 'awaitingReadback';
        this.requests.set(key,{desired,at:this.now()});
        try {
            await this.driver.execute(key,desired);
            return 'awaitingReadback';
        } catch {return 'commandError';}
    }
    async applyBrightness(values) {
        if (this.brightness.mode!=='auto') return;
        const camera=this.brightness.source==='camera';
        let lux;
        if (camera) {
            if (values.get('info.cameraActive')===true) lux=values.get('info.cameraBrightness');
        } else {
            try { lux=await this.readSensor(this.brightness.sensorId,'number'); } catch { /* no command on unavailable sensor */ }
        }
        if (!(camera?validBrightness(lux):validLux(lux))) {
            this.target=undefined;
            await this.set('lux',null);
            await this.set('relativeLight',null);
            await this.set('brightnessTarget',null);
            await this.set('brightnessStatus',camera?'waitingForCamera':'waitingForSensor');
            return;
        }
        this.target=brightnessTarget(lux,this.target,this.brightness);
        await this.set('lux',camera?null:lux);
        await this.set('relativeLight',camera?lux:null);
        await this.set('brightnessTarget',this.target??null);
        if (this.target===undefined) {
            await this.set('brightnessStatus','withinBand');
            return;
        }
        const current=values.get('display.brightness');
        await this.set('brightnessStatus',await this.command('display.brightness',this.target,validBrightness(current)?current:undefined));
    }
    async applyMotion(values) {
        if (this.motion.mode!=='auto') return;
        const camera=this.motion.source==='camera';
        let motion;
        if (camera) {
            if (values.get('info.cameraActive')===true) motion=values.get('info.cameraMotion');
        } else {
            try {motion=await this.readSensor(this.motion.sensorId,'boolean');} catch { /* no command on unavailable sensor */ }
        }
        if (typeof motion!=='boolean') {
            this.idleSince=null;
            this.blankConfirmed=false;
            await this.set('motionDetected',null);
            await this.set('idleSeconds',null);
            await this.set('motionStatus',camera?'waitingForCamera':'waitingForSensor');
            return;
        }
        if (this.motion.invert) motion=!motion;
        await this.set('motionDetected',motion);
        const current=values.get(this.blankKey);
        const readback=typeof current==='boolean'?current:undefined;
        if (motion) {
            this.idleSince=null;
            this.blankConfirmed=false;
            await this.set('idleSeconds',0);
            await this.set('motionStatus',await this.command(this.blankKey,false,readback));
            return;
        }
        // If a user taps to dismiss the blank overlay, grant a new complete idle interval.
        if (this.idleSince===null || (this.blankConfirmed && readback===false)) {
            this.idleSince=this.now();
            this.blankConfirmed=false;
            this.requests.delete(this.blankKey);
        }
        const elapsed=Math.max(0,Math.floor((this.now()-this.idleSince)/1000));
        await this.set('idleSeconds',elapsed);
        if (elapsed < this.motion.delaySeconds) {
            await this.set('motionStatus','waitingForIdle');
            return;
        }
        if (readback===true) this.blankConfirmed=true;
        await this.set('motionStatus',await this.command(this.blankKey,true,readback));
    }
    async apply(values) {
        if (this.signal?.aborted) return;
        // Device commands are kept in the same serialized per-device queue as regular polling.
        await this.applyMotion(values);
        if (!this.signal?.aborted) await this.applyBrightness(values);
    }
}
module.exports={configureDisplayRules,brightnessTarget,DisplayRules};
