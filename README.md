# Tablet Manager für ioBroker

**0.1.0 – Entwicklungs- und Testversion (Alpha).** Eigenständiges Projekt, kein Fork und kein Update des alten Fully Tablet Control. Es kann neben dem alten Adapter installiert werden. Es ersetzt dessen Datenpunkte nicht automatisch.

Ziel des Projekts: eine gemeinsame Geräteverwaltung für verschiedene Tablet-Systeme. In dieser Version ist ausschließlich **Fully Kiosk Browser** implementiert; FreeKiosk, MQTT, ADB und eine generische REST-Anbindung folgen später.

## Funktionen in 0.1.0

- Mehrere Tablets in einer Instanz, mit einzeln aktivierbaren Geräten und eigener IP / Hostname und Port.
- jsonConfig-Oberfläche im ioBroker Admin (Deutsch/Englisch).
- Verbindungsprüfung, Abfrageintervall und Timeout.
- Akkustand, angeschlossenes Netzteil, Modell, App-Version, WLAN-SSID (falls vom Gerät geliefert), Online-Status und Zeitpunkt des letzten Kontakts.
- Display an/aus, Helligkeit in Prozent (Umrechnung auf Fully-Werte 0–255), Bildschirmschoner.
- Browser-URL setzen, Seite neu laden, Browser in den Vordergrund holen, Text-to-Speech.
- Klassisches Fully-REST-Format mit `cmd=...` oder modernes API-Pfadformat.
- Passwort oder API-Token (Token setzt moderne Fully-Version voraus).
- Acht verschlüsselte Zugangsprofile, die von beliebig vielen Tablets verwendet werden können; unterschiedliche Zugangsdaten brauchen unterschiedliche Profile.
- Fehler- und Befehlsstatus pro Tablet. Keine externe Telemetrie.

Noch nicht in 0.1.0: Ladesteuerung per Steckdose, automatische Helligkeits- und Bildschirmregeln, Screenshots/Kamera, Bewegung, Telegram, VIS-Umschaltlogik, automatische Migration und weitere Gerätetreiber.

## Voraussetzungen

- Für diese Testversion vorgesehen: Node.js >= 20 (empfohlen 22), js-controller >= 6, Admin >= 7.
- Fully Kiosk Browser mit PLUS-Lizenz und aktivierter Remote Administration.
- ioBroker und Tablets müssen sich im erreichbaren Heimnetz befinden.
- Bei HTTPS wird nur ein vertrauenswürdiges Zertifikat akzeptiert; die Zertifikatsprüfung ist nicht abschaltbar.

Diese Mindestversionen sind Zielvorgaben; die echte ioBroker-Integration wurde noch nicht auf einer laufenden ioBroker-Instanz getestet. Die automatisierten Tests liefen mit Node.js 24.

## Erstinstallation (Testsystem)

Sichere ioBroker vorher und belasse den alten Adapter unverändert. Vermeide parallele widersprüchliche Display- und Laderegeln für dasselbe Tablet.

### Option A – Testpaket auf dem ioBroker-Host

1. Kopiere `iobroker.tablet-manager-0.1.0.tgz` auf den ioBroker-Host (z. B. in das Home-Verzeichnis des Benutzers, der ioBroker verwaltet).
2. Prüfe mit `node -v`, `iobroker version` und `iobroker list adapters` deine Versionen.
3. Verwende den absoluten, auf deinem Host vorhandenen Dateipfad. Beispiel für den Download in deinem Home-Verzeichnis:

   ```bash
   iobroker url "$HOME/iobroker.tablet-manager-0.1.0.tgz" tablet-manager
   ```

   Die lokale Archivinstallation ist abhängig von der Controller-Version und wurde hier nicht auf einem echten Host verifiziert. Falls der Befehl fehlschlägt, **nicht** manuell als root in node_modules installieren. Nutze Option B oder teile das Installationsprotokoll mit.

4. Falls keine Instanz automatisch erstellt wurde:

   ```bash
   iobroker add tablet-manager
   ```

### Option B – eigenes GitHub-Repository

1. Das Quellcode-ZIP entpacken und den Inhalt des Ordners `ioBroker.tablet-manager` in ein eigenes, neues Repository gleichen Namens übernehmen. GitHub-Repository und npm-Paket wurden noch nicht veröffentlicht.
2. Auf das eigene Repository committen. Niemals echte Zugangsdaten in den Quellcode oder das Repository aufnehmen.
3. In ioBroker Admin über **Adapter → Installation aus eigener Quelle** die echte GitHub-URL deines Repositorys verwenden. Alternativ per CLI:

   ```bash
   iobroker url https://github.com/DEIN-BENUTZERNAME/ioBroker.tablet-manager
   ```

   `DEIN-BENUTZERNAME` ist ein Platzhalter.
4. Eine Instanz anlegen, sofern nicht bereits vorhanden. Eine Testinstallation ist kein Repository-Release.

## Ersteinrichtung

1. Auf dem Android-Tablet in Fully Kiosk die Remote Administration aktivieren, ein starkes Passwort setzen und Port prüfen (Standard 2323).
2. In Admin die Instanz `tablet-manager.0` öffnen.
3. Im Tab **Zugangsdaten** für jedes verwendete Profil das Remote-Admin-Passwort bzw. den API-Token eingeben.
4. Im Tab **Geräte** ein Tablet hinzufügen: Name (z. B. Tablet-Flur), Treiber Fully Kiosk, Host bzw. IP, Port, Protokoll, Anmeldetyp und Profilnummer.
5. Die Option **Klassisch** ist bei Passwortanmeldung die Voreinstellung; bei neuerer Fully-Version kann das moderne API-Format gewählt werden. Token nutzt immer das moderne Format und muss die entsprechenden API-Rechte haben.
6. Speichern und Instanz starten; bei Bedarf **Verbindungen prüfen** anklicken. Die Prüfung verwendet gespeicherte Einstellungen. Auch unter Objekte/Protokoll lässt sich der Status sehen.
7. Ein Tablet zuerst testen. Danach weitere hinzufügen.

Beispiel: Flur → Profil 1, Küche → Profil 2, Wohnzimmer → Profil 3. Bei identischen Zugangsdaten kann überall das gleiche Profil ausgewählt werden. Geräte, die deaktiviert oder entfernt wurden, behalten ihre alten Datenpunkte, werden beim Neustart aber als offline markiert. Geräte-ID bleibt bei gleicher Namensnormalisierung stabil; nach Umbenennen entstehen andere Datenpunkte.

## Datenpunkte

Beispiel für `tablet-manager.0.Tablet-Flur`:

| Pfad relativ zum Gerät | Typ | Zugriff |
|---|---|---|
| info.online | boolean | lesen |
| info.driver | string | lesen |
| info.batteryLevel | number, % | lesen |
| info.plugged | boolean | lesen |
| info.model | string | lesen |
| info.appVersion | string | lesen |
| info.wifiSsid | string | lesen |
| info.lastSeen | Unix-Zeit in ms | lesen |
| info.lastError | string | lesen |
| info.commandResult | string | lesen |
| display.power | boolean | lesen/schreiben |
| display.brightness | number, 0–100 % | lesen/schreiben |
| display.screensaver | boolean | lesen/schreiben |
| browser.url | string (HTTP/HTTPS) | lesen/schreiben |
| browser.reload | boolean, true löst aus | schreiben |
| browser.foreground | boolean, true löst aus | schreiben |
| commands.speak | string | schreiben |
| commands.refresh | boolean, true löst aus | schreiben |

`info.connection` auf Instanzebene ist true, wenn mindestens ein konfiguriertes Tablet online ist. Bei Offline-Geräten bleiben die letzten bekannten Messwerte erhalten; deshalb in Automatisierungen immer `info.online` beachten. Fehlende Messwerte werden nicht erfunden. Geräteseitig kann eine Funktion Berechtigungen benötigen. Bei Schreibbefehlen wird die tatsächliche Geräteinformation nachgelesen; ein API-Erfolg allein garantiert nicht, dass die Einstellung schon angewendet wurde.

### Beispiele im ioBroker-JavaScript-Adapter

```js
setState('tablet-manager.0.Tablet-Flur.display.power', true, false);
setState('tablet-manager.0.Tablet-Flur.display.brightness', 45, false);
setState('tablet-manager.0.Tablet-Flur.browser.url', 'http://vis-host:8082/vis-2/', false);
setState('tablet-manager.0.Tablet-Flur.commands.speak', 'Hallo!', false);
```

## Sicherheit

Profile sind mit ioBroker-Standardmechanismen (`encryptedNative` und `protectedNative`) zur verschlüsselten Speicherung und eingeschränkten Lesbarkeit vorgesehen. Keine Passwörter in der Geräte-Tabelle, in Logs oder in Datenpunkten. Keine Weiterleitung von API-Anfragen an andere Hosts. HTTP überträgt das Passwort/den Token dennoch unverschlüsselt; nur in vertrauenswürdigen lokalen Netzwerken verwenden, HTTPS bevorzugen. Keine Portfreigabe zum Internet. Datenpunkte (einschließlich der aktuellen Browser-URL und SSID) können sensible Inhalte enthalten; passende ioBroker-Zugriffsrechte setzen.

## Architektur und Entwicklung

```text
ioBroker.tablet-manager/
  main.js                 ioBroker-Adapter / Ereignisse
  lib/config.js           Prüfung der Konfiguration
  lib/manager.js          Polling, Befehlswarteschlange, Lebenszyklus
  lib/states.js           einheitliche Datenpunktdefinitionen
  lib/drivers/index.js    Treiberfabrik
  lib/drivers/fully.js    Fully REST; unabhängig von ioBroker
  admin/jsonConfig.json   ioBroker-Konfigurationsoberfläche
  test/                  automatisierte Tests
  package.json
  io-package.json
```

Ein neuer Treiber erfüllt die Schnittstelle `read(): Promise<Record<string, ...>>`, `execute(command, value): Promise<void>` und `commands: Set<string>`. Er wird in der Treiberfabrik, Konfigurationsprüfung und Oberfläche hinzugefügt. Gegebenenfalls wird das gemeinsame Datenpunktmodell um Fähigkeiten pro Treiber erweitert. 

Tests im Quellcode-Ordner:

```bash
npm test
```

Die Tests benötigen keine echte ioBroker-Instanz oder Hardware; Fully-Antworten und ioBroker werden simuliert. Für den realen Test müssen Adapter-Core, Controller und Admin installiert sein. Der Quellcode verwendet JavaScript (CommonJS) ohne Build-Schritt; TypeScript-Migration ist möglich. Der separate Adaptername und die neue Struktur sind absichtlich nicht automatisch abwärtskompatibel zum alten Adapter.

## Quellen

- ioBroker Adapterentwicklung: https://www.iobroker.com/docs/dev/adapterdev.md
- ioBroker Paketformat: https://www.iobroker.com/docs/dev/iopackage.md
- Admin JSON-Konfiguration: https://github.com/ioBroker/ioBroker.admin/blob/master/packages/jsonConfig/README.md
- Fully Kiosk REST API: https://www.fully-kiosk.com/docs/en/api/rest

## Roadmap

0.2: FreeKiosk-Treiber (REST), Fähigkeiten je Treiber.  
0.3: Laderegelung und automatische Helligkeit/Display.  
0.4: MQTT und weitere HTTP-/ADB-Treiber.  
1.0: Hardware- und Integrationstests, Migration, Veröffentlichung nach Repository-Prüfung.
