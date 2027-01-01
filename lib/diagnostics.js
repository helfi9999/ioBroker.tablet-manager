'use strict';
const escapeHtml=value=>String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function isAdminSender(from) { return typeof from==='string'&&/^system\.adapter\.admin\.\d+$/.test(from); }
const messages={
    select:'Bitte ein Tablet auswählen / Select a tablet.',
    notReady:'Instanz nicht bereit / Instance not ready.',
    busy:'Abruf läuft bereits / Request already in progress.',
    update:'Client 0.3.10 oder neuer erforderlich / Client 0.3.10 or newer required.',
    denied:'Diagnoseabruf am Tablet freigeben und Token prüfen / Enable local diagnostic permission and check token.',
    failed:'Abruf fehlgeschlagen: Verbindung prüfen / Request failed: check connection.',
};
function diagnosticsView(result) {
    if(result?.status!=='ok')return '<p>'+escapeHtml(messages[result?.status]??messages.failed)+'</p>';
    const {id,history}=result;
    if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(id)||typeof history!=='string')
        return '<p>'+messages.failed+'</p>';
    const filename='tablet-manager-'+id+'-diagnose.txt';
    const href='data:text/plain;charset=utf-8;base64,'+Buffer.from(history,'utf8').toString('base64');
    const count=history?history.split('\n').length:0;
    return '<div><strong>'+escapeHtml(id)+'</strong> · '+count+' / 300<br>'+
        '<a download="'+filename+'" href="'+href+'">Diagnose herunterladen / Download .txt</a>'+
        '<pre style="max-height:420px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text">'+
        escapeHtml(history||'Keine Einträge / No entries')+'</pre></div>';
}
module.exports={diagnosticsView,isAdminSender};
