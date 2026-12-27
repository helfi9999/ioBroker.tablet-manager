'use strict';
const translations = require('./state-names.json');
const name = (en,de) => ({en,de,...translations[en]});

// Refresh metadata of legacy or inactive states without changing values or access.
function legacyMetadata(common) {
    const update = {};
    const label = common?.name;
    if (label && typeof label === 'object' && Object.hasOwn(translations,label.en) &&
        Object.keys(translations[label.en]).some(lang => typeof label[lang] !== 'string' || !label[lang].trim())) {
        update.name = {...label};
        for (const [lang,value] of Object.entries(translations[label.en])) {
            if (typeof label[lang] !== 'string' || !label[lang].trim()) update.name[lang] = value;
        }
    }
    if (common?.type === 'boolean' && common.role === 'switch' && common.write === false) update.role = 'indicator';
    return update;
}
const state = (en,de,type,role,write=false,extra={}) => ({name:name(en,de),type,role,read:true,write,...extra});
const STATES = {
    'info.remoteSettingsAllowed':state('Remote settings allowed','Fernkonfiguration erlaubt','boolean','indicator'),
    'info.startUrl':state('Saved start address','Gespeicherte VIS-Startadresse','string','url'),
    'info.physicalSleepEnabled':state('Experimental physical display-off enabled','Experimentelles Display-Aus aktiviert','boolean','indicator'),
    'info.physicalSleepRemoteAllowed':state('Physical display-off remote configuration allowed','Display-Aus-Fernkonfiguration erlaubt','boolean','indicator'),
    'info.physicalSleepArmed':state('Physical display-off cycle armed','Display-Aus-Zyklus bereit','boolean','indicator'),
    'info.physicalSleepStatus':state('Physical display-off status','Display-Aus-Status','string','text'),
    'info.androidScreenTimeoutSeconds':state('Android screen timeout','Android-Bildschirmtimeout','number','value',false,{unit:'s',min:0}),
    'display.physicalSleepEnabled':state('Experimental physical display-off setting','Display vollständig ausschalten (experimentell)','boolean','switch',true),
    'info.cameraSensitivity':state('Camera sensitivity','Kameraempfindlichkeit','number','value',false,{min:1,max:100}),
    'info.online':state('Online','Erreichbar','boolean','indicator.reachable',false,{def:false}),
    'info.driver':state('Driver','Gerätetreiber','string','text'),
    'info.androidVersion':state('Android version','Android-Version','string','text'),
    'info.batteryTemperature':state('Battery temperature','Akkutemperatur','number','value.temperature',false,{unit:'°C'}),
    'info.batteryLevel':state('Battery level','Akkustand','number','value.battery',false,{min:0,max:100,unit:'%'}),
    'info.plugged':state('Power connected','Netzteil angeschlossen','boolean','indicator'),
    'info.autoStartEnabled':state('Start after restart enabled','Autostart aktiviert','boolean','indicator'),
    'info.autoStartMode':state('Startup mode','Autostart-Verfahren','string','text'),
    'info.fullscreenOnStart':state('Open in fullscreen on launch','Beim App-Start im Vollbild öffnen','boolean','indicator'),
    'info.fullscreen':state('Fullscreen active','Vollbild aktiv','boolean','indicator'),
    'info.cameraActive':state('Camera sensor active','Kamerasensor aktiv','boolean','indicator',false),
    'info.cameraStatus':state('Camera sensor status','Kamerasensor Status','string','text'),
    'info.cameraBrightness':state('Relative scene brightness (not lux)','Relative Kamerahelligkeit (kein Lux)','number','value.brightness',false,{unit:'%',min:0,max:100}),
    'info.cameraMotion':state('Camera motion detected','Kamerabewegung erkannt','boolean','sensor.motion'),
    'info.model':state('Device model','Gerätemodell','string','text'),
    'info.appVersion':state('App version','App-Version','string','text'),
    'info.visRecoveryEnabled':state('Automatic VIS recovery enabled','Automatische VIS-Wiederherstellung aktiviert','boolean','indicator'),
    'info.visRecoveryStatus':state('VIS webserver recovery status','VIS-Verbindungsstatus','string','text'),
    'info.visRecoveryPending':state('VIS recovery pending','VIS-Wiederherstellung ausstehend','boolean','indicator'),
    'info.visRecoveryLastReload':state('Last automatic VIS reload attempt (Unix ms)','Letzter automatischer VIS-Neuladeversuch (Unix ms)','number','value.time'),
    'info.webZoomEnabled':state('VIS pinch zoom allowed','VIS-Fingerzoom erlaubt','boolean','indicator'),
    'info.webOverview':state('VIS fit width overview','VIS-Übersichtsmodus','boolean','indicator'),
    'info.webWideViewport':state('VIS wide viewport','VIS weiter Ansichtsbereich','boolean','indicator'),
    'info.webInitialScale':state('Configured VIS initial scale (0 automatic)','VIS-Startskalierung (0 automatisch)','number','value',false,{unit:'%',min:0,max:300}),
    'info.webTextZoom':state('Configured VIS font size','VIS-Schriftgröße','number','value',false,{unit:'%',min:50,max:200}),
    'info.webDesktopMode':state('VIS desktop user agent requested','VIS Desktop-Ansicht angefordert','boolean','indicator'),
    'info.webResetZoom':state('VIS reapply initial scale on new page','VIS Startzoom bei neuem Seitenaufruf','boolean','indicator'),
    'info.webPositionLock':state('VIS main viewport position locked','VIS-Position fixiert','boolean','indicator'),
    'info.latestAppVersion':state('Latest published Client version','Letzte veröffentlichte Client-Version','string','text'),
    'info.updateAutoCheck':state('Automatic update check enabled','Automatische Updateprüfung aktiviert','boolean','indicator'),
    'info.updateCheckStatus':state('Update check status','Updateprüfstatus','string','text'),
    'info.updateAvailable':state('New client update available','Neues Client-Update verfügbar','boolean','indicator'),
    'info.lastUpdateCheck':state('Last update check completed (Unix ms)','Letzte abgeschlossene Updateprüfung (Unix ms)','number','value.time'),
    'info.wifiSsid':state('Wi-Fi network','WLAN-Netz','string','text'),
    'info.lastSeen':state('Last contact','Letzter Kontakt','number','value.time',false),
    'info.commandResult':state('Command result','Befehlsergebnis','string','text',false,{def:''}),
    'info.lastError':state('Last error','Letzter Fehler','string','text',false,{def:''}),
    'display.blank':state('Blank app display (not physical power)','App-Bildschirm ausblenden (kein echtes Ausschalten)','boolean','switch',true),
    'display.power':state('Display power','Bildschirm an/aus','boolean','switch',true),
    'display.brightness':state('Brightness','Helligkeit','number','level.dimmer',true,{min:0,max:100,unit:'%'}),
    'display.screensaver':state('Screensaver','Bildschirmschoner','boolean','switch',true),
    'browser.url':state('Current/open URL','Aktuelle/zu öffnende URL','string','url',true),
    'browser.reload':state('Reload','Neu laden','boolean','button',true,{def:false,read:false}),
    'browser.foreground':state('Bring to foreground','In den Vordergrund','boolean','button',true,{def:false,read:false}),
    'commands.speak':state('Text to speech','Sprachausgabe','string','text',true,{def:'',read:false}),
    'commands.refresh':state('Refresh information','Aktualisieren','boolean','button',true,{def:false,read:false}),
};
const MOMENTARY = new Set(['browser.reload','browser.foreground','commands.speak','commands.refresh']);
module.exports = { STATES, MOMENTARY, name, legacyMetadata };
