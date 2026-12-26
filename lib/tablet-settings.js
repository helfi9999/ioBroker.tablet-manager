'use strict';

const FIELDS=Object.freeze({
    startUrl:{label:'VIS-Startadresse',type:'url'},
    webZoomEnabled:{label:'Fingerzoom',type:'boolean'},
    webOverview:{label:'Übersichtsmodus',type:'boolean'},
    webWideViewport:{label:'Breiter Ansichtsbereich',type:'boolean'},
    webInitialScale:{label:'Startskalierung (%)',type:'number',min:10,max:300,zero:true},
    webTextZoom:{label:'Schriftgröße (%)',type:'number',min:50,max:200},
    webDesktopMode:{label:'Desktop-Ansicht',type:'boolean'},
    webResetZoom:{label:'Zoom nach Seitenwechsel zurücksetzen',type:'boolean'},
    webPositionLock:{label:'VIS-Position fixieren',type:'boolean'},
    cameraSensitivity:{label:'Kameraempfindlichkeit',type:'number',min:1,max:100},
    physicalSleepEnabled:{label:'Display vollständig ausschalten (experimentell)',type:'boolean'},
    autoStartEnabled:{label:'Autostart',type:'boolean'},
    fullscreenOnStart:{label:'Vollbild beim Start',type:'boolean'},
    visRecoveryEnabled:{label:'VIS nach Ausfall wiederherstellen',type:'boolean'},
});

function validUrl(value) {
    if(typeof value!=='string'||value.length>4096||!/^https?:\/\//i.test(value)||/[\s\\\x00-\x1f\x7f]/.test(value))return false;
    try {
        const u=new URL(value);
        return !!u.hostname&&!u.username&&!u.password&&u.href.length<=4096;
    } catch {return false;}
}
function validValue(key,value) {
    if(!Object.hasOwn(FIELDS,key))return false;
    const f=FIELDS[key];
    if(f.type==='boolean')return typeof value==='boolean';
    if(f.type==='url')return validUrl(value);
    return Number.isInteger(value)&&((f.zero&&value===0)||(value>=f.min&&value<=f.max));
}
function validatePatch(patch) {
    if(!patch||typeof patch!=='object'||Array.isArray(patch))return false;
    const entries=Object.entries(patch);
    return entries.length>0&&entries.every(([k,v])=>validValue(k,v));
}
function parseValue(key,raw) {
    if(!Object.hasOwn(FIELDS,key)||typeof raw!=='string')throw new Error('Ungültige Einstellung');
    const f=FIELDS[key], s=raw.trim();
    let value=s;
    if(f.type==='boolean') {
        if(['ein','true','1','on'].includes(s.toLowerCase()))value=true;
        else if(['aus','false','0','off'].includes(s.toLowerCase()))value=false;
        else throw new Error('Ein oder Aus eingeben');
    } else if(f.type==='number') {
        if(!/^\d{1,3}$/.test(s))throw new Error('Ganze Zahl eingeben');
        value=Number(s);
    } else if(validUrl(s))value=new URL(s).href;
    if(!validValue(key,value))throw new Error('Wert außerhalb des erlaubten Bereichs oder ungültige Adresse');
    return value;
}
// Only explicit, saved, selected rows; reject the whole request on configuration errors.
function collectPatches(rows,devices) {
    const patches=new Map(), errors=[];
    if(!Array.isArray(rows))return {patches,errors};
    for(const [i,row] of rows.entries()) {
        if(row?.enabled!==true)continue;
        const device=devices.find(d=>d.name===row.device&&d.driver==='client');
        try {
            if(!device)throw new Error('Kein passender aktiver Tablet Manager Client');
            const value=parseValue(row.setting,row.value);
            if(!patches.has(device.id))patches.set(device.id,{});
            const patch=patches.get(device.id);
            if(Object.hasOwn(patch,row.setting))throw new Error('Einstellung für dieses Tablet doppelt vorhanden');
            patch[row.setting]=value;
        } catch(e) {errors.push('Zeile '+(i+1)+': '+e.message);}
    }
    return {patches,errors};
}
function currentSettings(values) {
    const patch={};
    for(const key of Object.keys(FIELDS)) {
        const v=values['info.'+key];
        if(validValue(key,v)||(key==='startUrl'&&v===''))patch[key]=v;
    }
    // Read-only fields for the report. Never include these in the writable allowlist.
    for(const key of ['physicalSleepRemoteAllowed','physicalSleepArmed']){
        if(typeof values['info.'+key]==='boolean')patch[key]=values['info.'+key];
    }
    const status=values['info.physicalSleepStatus'];
    if(typeof status==='string'&&status.length<=256)patch.physicalSleepStatus=status;
    const timeout=values['info.androidScreenTimeoutSeconds'];
    if(Number.isSafeInteger(timeout)&&timeout>=0&&timeout<=2147483647)patch.androidScreenTimeoutSeconds=timeout;
    return patch;
}


// The Admin "state" control renders this HTML. All device-provided and
// configured values are text only, escaped even when included in a cell.
// The state is never used as a source of configuration or commands.
const escapeHtml=value=>String(value).replace(/[&<>"']/g,c=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[c]);

function settingsReport(devices,snapshots) {
    const clients=devices.filter(d=>d.driver==='client');
    if(!clients.length)return '<p>Keine aktiven Tablet Manager Clients vorhanden.</p>';
    if(!clients.some(d=>snapshots.has(d.id)))return '<p>Noch nicht ausgelesen. Bitte oben auf „Tablet-Einstellungen auslesen“ klicken.</p>';
    const columns=clients.map(d=>({name:d.name,snapshot:snapshots.get(d.id)}));
    const cell=(value,heading=false)=>{
        const tag=heading?'th':'td';
        return '<'+tag+' style="text-align:left;vertical-align:top;padding:6px 12px;border-bottom:1px solid rgba(128,128,128,0.28);overflow-wrap:anywhere;min-width:140px">'+escapeHtml(value)+'</'+tag+'>';
    };
    const row=(label,values)=>'<tr>'+cell(label,true)+values.map(v=>cell(v)).join('')+'</tr>';
    const displayValue=(column,key)=>{
        const values=column.snapshot?.values;
        if(!values||!Object.hasOwn(values,key))return '—';
        const value=values[key];
        if(value===true)return 'Ein';
        if(value===false)return 'Aus';
        if(key==='androidScreenTimeoutSeconds')return value+' s';
        if(key==='webInitialScale'&&value===0)return '0 % (automatisch)';
        if(['webInitialScale','webTextZoom'].includes(key))return value+' %';
        return value===''?'Nicht eingestellt':String(value);
    };
    const stamp=column=>column.snapshot?.at?
        new Date(column.snapshot.at).toLocaleString('de-DE'): '—';
    return '<div style="max-width:100%;overflow-x:auto">'+
        '<table style="border-collapse:collapse;width:100%;font-size:0.875rem">'+
        '<thead><tr>'+cell('Einstellung',true)+columns.map(c=>cell(c.name,true)).join('')+'</tr></thead><tbody>'+
        row('Status',columns.map(c=>c.snapshot?.status??'Noch nicht ausgelesen'))+
        row('Stand (Serverzeit)',columns.map(stamp))+
        Object.entries(FIELDS).map(([key,f])=>row(f.label,columns.map(c=>displayValue(c,key)))).join('')+
        Object.entries({physicalSleepRemoteAllowed:'Display-Aus-Fernkonfiguration erlaubt',
            physicalSleepArmed:'Display-Aus-Zyklus bereit',physicalSleepStatus:'Display-Aus-Status',
            androidScreenTimeoutSeconds:'Android-Bildschirmtimeout (nur lesen)'})
            .map(([key,label])=>row(label,columns.map(c=>displayValue(c,key)))).join('')+
        '</tbody></table></div>';
}

module.exports={settingsReport,FIELDS,validUrl,validValue,validatePatch,collectPatches,currentSettings};
