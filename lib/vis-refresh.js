'use strict';

const integer = (value,min,max) => (typeof value==='number'||(typeof value==='string'&&/^\d+$/.test(value)))
    &&Number.isInteger(Number(value))&&Number(value)>=min&&Number(value)<=max;

// One opt-in association per tablet. Never subscribe to wildcard project files.
function configureVisRefresh(rows,devices,errors) {
    const byName=new Map(devices.map(d=>[d.name,d]));
    const seen=new Set();
    for(const d of devices)d.visRefresh=null;
    for(const [i,row] of (Array.isArray(rows)?rows:[]).entries()) {
        const d=byName.get(typeof row?.device==='string'?row.device.trim():'');
        const warn=msg=>errors.push('VIS refresh row '+(i+1)+': '+msg);
        if(!d){warn('no matching active tablet');continue;}
        if(seen.has(d.id)){d.visRefresh=null;warn('duplicate tablet; automation disabled');continue;}
        seen.add(d.id);
        if(row.enabled!==true)continue;
        const {instance=0,project='main',delaySeconds=5}=row;
        if(!integer(instance,0,999)||!integer(delaySeconds,1,120)||
            typeof project!=='string'||! /^[\p{L}\p{N}_ -]{1,100}$/u.test(project.trim())) {
            warn('invalid VIS instance, project or delay');continue;
        }
        const name=project.trim();
        d.visRefresh={id:'vis-2.'+Number(instance),path:name+'/vis-views.json',project:name,delayMs:Number(delaySeconds)*1000};
    }
}

// VIS-2 runtime uses index.html?project-name#view; the implicit project is main.
// Do not refresh an editor, external website, or a different project.
function matchesVisRuntime(address,project) {
    if(typeof address!=='string')return false;
    try {
        const url=new URL(address);
        if(!['http:','https:'].includes(url.protocol)||! /\/vis-2\/(?:index\.html)?$/.test(url.pathname))return false;
        const query=url.search.slice(1);
        const first=query.split('&',1)[0];
        const current=url.searchParams.get('project')||(first&&!first.includes('=')?decodeURIComponent(first.replace(/\+/g,' ')):'main');
        return current===project;
    } catch {return false;}
}

function groupKey(id,path){return JSON.stringify([id,path]);}

async function subscription(adapter,action,id,path) {
    const asyncMethod=adapter[action+'ForeignFilesAsync'];
    // js-controller file subscriptions take an options object before any callback.
    // Passing a function in this position is rejected by parameter validation.
    if(typeof asyncMethod==='function')return asyncMethod.call(adapter,id,path,{});
    const method=adapter[action+'ForeignFiles'];
    if(typeof method!=='function')throw new Error('File subscriptions unavailable');
    return new Promise((resolve,reject)=>{
        const result=method.call(adapter,id,path,{},error=>error?reject(error):resolve());
        if(result&&typeof result.then==='function')result.then(resolve,reject);
    });
}

// This API never needs tablet credentials. Bound/sanitize controller messages in
// case a lower-level error contains control characters, URLs or named secrets.
function subscriptionError(error) {
    const message=typeof error?.message==='string'?error.message:typeof error==='string'?error:'unknown file subscription error';
    return message.replace(/[\x00-\x1f\x7f]/g,' ')
        .replace(/\b(?:https?|rediss?):\/\/[^\s]+/gi,'[redacted URL]')
        .replace(/\b(?:bearer|password|token|secret|authorization)\s*[:=]?\s*[^ ,;]+/gi,'[redacted]')
        .slice(0,200);
}

module.exports={configureVisRefresh,matchesVisRuntime,groupKey,subscription,subscriptionError};
