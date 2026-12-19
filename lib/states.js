'use strict';
const name = (en,de) => ({en,de});
const state = (en,de,type,role,write=false,extra={}) => ({name:name(en,de),type,role,read:true,write,...extra});
const STATES = {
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
module.exports = { STATES, MOMENTARY, name };
