> Historische deutschsprachige Dokumentation bis Version 0.3.7. Für aktuelle Voraussetzungen und Installation bitte die [aktuelle README](../README.md) verwenden. Ältere Installations- und Update-Anleitungen sind nicht mehr der empfohlene Weg.

# Tablet Manager für ioBroker

![Tablet Manager](admin/tablet-manager.png)

**English:** Local tablet management for ioBroker, with support for Fully Kiosk and the dedicated Android client. Android source and APK releases are maintained in the [separate client repository](https://github.com/helfi9999/tablet-manager-android). Apple iOS/iPadOS is planned, not currently supported.

**Deutsch:** Lokale Tablet-Verwaltung für ioBroker mit Fully Kiosk und eigenem Android-Client. Apple iOS/iPadOS ist als spätere Erweiterung geplant und wird derzeit nicht unterstützt.

**0.3.7 – Alpha:** Projekttrennung, Logo und Metadaten. Die Adapter-API bleibt unverändert. Bestehende Android-Installationen bis 0.3.0 benötigen einmalig die signierte Übergangsversion 0.3.1 aus dem [bisherigen Repository](https://github.com/helfi9999/ioBroker.tablet-manager/releases). Nicht deinstallieren.

Die nachfolgenden älteren Versionshinweise sind historisch; Android-Builds und Signierung erfolgen künftig im separaten Client-Repository.

## Ferndiagnose (Testversion 0.3.13)

Android Client 0.3.10 oder neuer installieren und lokal **Diagnoseabruf über ioBroker erlauben** einschalten. In der Instanzkonfiguration unter **Diagnose** das gewünschte Tablet auswählen. Das Protokoll wird einmalig abgerufen und kann als Textdatei heruntergeladen oder kopiert werden. Für eine neue Abfrage die leere Auswahl und danach das Tablet wählen. Die Freigabe ist standardmäßig aus und kann nicht ferngesteuert werden. Auch im vom Client selbst gesteuerten Display-Aus-Zyklus möglich, sofern seine authentifizierte REST-API erreichbar ist. Keine dauerhafte Kopie im ioBroker-Dateisystem oder in Datenpunkten. Keine Portfreigabe; nur im geschützten WLAN verwenden.

## Android-App installieren

**[Android Client 0.3.8 (Pre-Release) herunterladen](https://github.com/helfi9999/tablet-manager-android/releases/tag/client-v0.3.8)** · [Alle Releases](https://github.com/helfi9999/tablet-manager-android/releases)

Scanne den QR-Code mit deinem Android-Tablet, um die Release-Seite zu öffnen. Die signierte APK findest du unter **Assets**.

[<img src="Tablet-Manager-Download-QR.png" alt="QR-Code zur Release-Seite des Tablet Manager Clients 0.3.8" width="220">](https://github.com/helfi9999/tablet-manager-android/releases/tag/client-v0.3.8)

1. Android 7.1 oder neuer: APK herunterladen, über Downloads öffnen und die Installation bestätigen. Falls erforderlich die Installation aus der verwendeten Quelle vorübergehend zulassen.
2. App öffnen, eigene VIS-Adresse eintragen, lokale REST-Steuerung einschalten und IP-Adresse sowie individuellen API-Token im ioBroker-Adapter eintragen. Token privat halten. Jedes Tablet erhält ein eigenes Geräteprofil.
3. Im Client unter **Updates** optional die automatische Prüfung aktivieren. Neue Versionen herunterladen und als Update bestätigen (bestehende App nicht deinstallieren).

**0.3.6 – Entwicklungs- und Testversion (Alpha).** Die ausgelesenen Einstellungen stehen direkt im Reiter **Tablet-Einstellungen** als Vergleichstabelle für die aktiven eigenen Clients. Jede Spalte zeigt den Gerätenamen, den Status und den Zeitpunkt der letzten Abfrage (Serverzeit). Nicht erreichbare oder ältere Geräte und fehlende Werte werden deutlich gekennzeichnet. Die Übersicht wird nach dem Auslesen und nach einer Übertragung aktualisiert; bloßes Auslesen verändert weder die App noch die gespeicherten Änderungszeilen. Zusätzlich bleiben die info-Datenpunkte verfügbar. Für die Anzeige wird Admin ab 7.1.0 benötigt. Android-Client unverändert bei 0.3.0 (versionCode 12), kein APK-Update erforderlich.

**0.3.5 – Entwicklungs- und Testversion (Alpha).** Android-Client 0.3.0 (versionCode 12). Optionale zentrale Tablet-Einstellungen.

### Fernkonfiguration über ioBroker

1. Aktualisiere die signierte App auf mindestens 0.3.0 (bestehende Signatur; die gespeicherten Werte und der Token bleiben erhalten).
2. In der App unter Geräteeinstellungen einmal **Fernkonfiguration über ioBroker erlauben** einschalten und speichern. Die lokale REST-Steuerung muss aktiviert sein. Der Schalter ist bei Updates und Neuinstallationen zunächst aus, falls noch nicht gesetzt.
3. In der Instanzkonfiguration unter **Tablet-Einstellungen** zuerst **Tablet-Einstellungen auslesen** wählen. Die bestätigten aktuellen Werte findest du direkt in der Übersicht des Reiters (ab 0.3.6) und zusätzlich unter Objekte → tablet-manager.0 → Gerätename → info (u. a. startUrl, cameraSensitivity und die bestehenden web-/Startoptionen). Nicht verbundene Geräte werden als nicht bestätigt gemeldet.
4. Eine Zeile pro gewünschter Änderung anlegen, den exakten Gerätenamen und die Einstellung wählen, z. B. Startskalierung = 75. Für Schalter Ein/Aus, für Startskalierung 0 oder 10–300, Schriftgröße 50–200 und Kameraempfindlichkeit 1–100 eingeben. Die Zeile anhaken und speichern.
5. Die Einstellungsdialoge auf dem Tablet schließen. Nach dem Speichern der Instanz **Gespeicherte Einstellungen übertragen** anklicken. Der Adapter prüft alle ausgewählten Zeilen vor der Übertragung, liest das Tablet frisch aus, sendet nur abweichende Werte je Gerät und bestätigt anschließend die erhaltenen Werte erneut. Haken nach erfolgreicher Übertragung entfernen und speichern, damit alte Aufträge nicht unbeabsichtigt erneut angewendet werden.

Es gibt keine automatische Änderung beim Adapterstart oder nach Wiederverbindung. Nicht erreichbare, ältere oder lokal nicht freigegebene Clients werden übersprungen; bei unbestätigten Anfragen am Tablet bzw. über erneutes Auslesen prüfen, ob die Änderung bereits angekommen ist. Nur aktiv konfigurierte eigene Clients werden angesprochen, Fully Kiosk bleibt unverändert. Die VIS-Ansicht bleibt erhalten, außer wenn die Startadresse bewusst geändert wird. Änderungen der WebView-Layoutoptionen können die aktuelle Seite neu laden. Autostart und Vollbild beim Start folgen weiterhin Androids Regeln; erforderliche Benachrichtigungsberechtigungen müssen lokal erteilt werden. Token, REST-Freigabe, Kamera-Freigabe, API-Fernkonfiguration selbst und Berechtigungen sind nicht fernänderbar. Nur im geschützten WLAN verwenden.

**0.3.4 – Entwicklungs- und Testversion (Alpha).** Fehlerkorrektur der VIS-Projektüberwachung. Der js-controller erwartet bei der Datei-An- und Abmeldung ein Optionsobjekt; dieses wird nun bei Promise- und Callback-API ausdrücklich übergeben. Neue Warnungen enthalten den gekürzten, bereinigten Fehlergrund. Der Android-Client bleibt bei Version 0.2.9 (versionCode 11); kein neues APK-Update erforderlich.

**0.3.3 – Entwicklungs- und Testversion (Alpha).** Android-Client 0.2.9 (versionCode 11). Optionale automatische VIS-Wiederherstellung nach WLAN- und Webserver-Ausfällen.

### VIS nach einem Ausfall automatisch wiederherstellen

Auf dem Tablet das Vollbild mit Zurück verlassen → **Einstellungen** → **VIS nach Verbindungsausfall wiederherstellen** einschalten und speichern. Die Einstellung ist pro Gerät gespeichert und standardmäßig aus. Der Client prüft etwa alle 10 Sekunden im Vordergrund die zum eingestellten VIS-Startdokument gehörende Webadresse. Unterstützt werden die üblichen VIS-/VIS-2-Runtime-Adressen mit `/vis/`, `/vis/index.html`, `/vis-2/` oder `/vis-2/index.html` am konfigurierten Server (auch mit Projekt-Query und Ansichtsfragment).

- Ist die Webadresse erreichbar, gibt es **keinen regelmäßigen Reload**. WLAN-Verlust, ein vorübergehender HTTP-Fehler der Hauptseite oder eine fehlgeschlagene Serverprüfung merken einen Wiederherstellungsbedarf vor.
- Sobald das aktive WLAN und die Webadresse wieder erreichbar sind, lädt die App einmal die letzte passende VIS-URL inklusive Projekt und Ansicht neu. Die gespeicherte Startadresse, API-Token, Skalierung, Positionssperre, schwarze Überlagerung und Kamera-Einstellungen bleiben unverändert. Normale Navigation innerhalb der VIS bleibt möglich. Wenn die zuvor geöffnete Ansicht im Projekt nicht mehr existiert, kann VIS selbst eine andere wählen.
- Bei erneuter Störung ist zwischen automatischen Neuladeversuchen eine Wartezeit von mindestens 30 Sekunden vorgesehen. Während eines normalen Hauptdokument-Ladevorgangs werden Prüfungen kurz zurückgestellt (höchstens 15 Sekunden). Die App wird nicht per WLAN eingeschaltet oder aus einem echten Android-Ruhezustand geweckt.
- Die Prüfung läuft asynchron über das aktive WLAN, nicht über Mobilfunk. Sie fragt nur das bekannte VIS-Hauptdokument ohne Query und Fragment ab (HEAD, bei 405/501 GET-Response-Header), ohne Weiterleitungen, ohne Cache, ohne Weitergabe von REST-Token oder WebView-Anmeldedaten. HTTPS-Zertifikatsprüfungen bleiben unverändert. Bei einem blockierenden Antwortcode, Redirect oder TLS-/Anmeldefehler wird kein automatisches Neuladen erzwungen. Keine zusätzliche Android-Berechtigung notwendig. Bei bewusstem Navigieren zu anderen Webadressen wird keine alte VIS-Ansicht erzwungen.
- Die Automatik benötigt weder einen laufenden Tablet-Manager-Adapter noch ein ioBroker-Skript. Sie prüft jedoch die Erreichbarkeit des Webservers und Hauptseiten-Ladefehler, **nicht** den internen VIS-WebSocket oder einzelne Widgets. Ein sehr kurzer Ausfall zwischen Prüfungen oder eine reine Socket-Verbindungsstörung bei weiter erreichbarem Webserver kann unbemerkt bleiben. Keine regelmäßige Neuinstallation oder Hintergrundüberwachung. Server mit verpflichtender Anmeldung/Redirect auf den Probe-Endpunkt können die Prüfung blockieren; dann normal anmelden und die Startseite erneut öffnen.

Neue nur lesbare Datenpunkte für den Tablet Manager Client unter `tablet-manager.0.<Gerät>.info`:

| Datenpunkt | Bedeutung |
|---|---|
| visRecoveryEnabled | Automatische VIS-Wiederherstellung aktiviert |
| visRecoveryStatus | off, idle, checking, waitingWifi, serverUnavailable, blocked, waitingRetry, reloading oder reachable |
| visRecoveryPending | Wiederherstellung ausstehend |
| visRecoveryLastReload | Zeitpunkt des letzten von der Automatik ausgelösten Neuladeversuchs (Unix-ms), 0 seit Start der Aktivität noch keiner |

`reachable` bezeichnet einen erfolgreichen HTTP-Test, nicht die Garantie, dass alle Widgets und der interne VIS-Socket funktionieren. Bei ausbleibender Geräteverbindung sind die Werte wie andere Client-Telemetriewerte nicht aktuell; `info.online` beachten. Die letzten Werte der aktuell geöffneten Ansicht werden nur im Speicher der laufenden Aktivität gehalten; ein tatsächlicher App-/Tablet-Neustart lädt weiterhin die konfigurierte Startadresse.

**Gerätetest:** Auf einer anderen VIS-Ansicht als der Startseite bleiben, WLAN am Tablet ca. 20–30 Sekunden ausschalten, dann wieder einschalten. Bei geöffneter App sollte die aktuelle VIS-Ansicht nach Erreichbarkeit zurückkehren. Prüfen, dass keine erneuten Reloads bei gesundem Server auftreten und die bisherigen Funktionen weiterarbeiten. Optional den Webserver in einem geplanten Wartungsfenster kurz stoppen/starten und dieselbe Prüfung durchführen. Die Java-Tests simulieren WLAN-/Server-Fehler, HTTP-Prüfungen, Fehlerseite, Ansichtserhalt und Retry-Cooldown. Der tatsächliche WebView-/WLAN-Verlauf auf Android muss noch am Gerät getestet werden.

**0.3.2 – Entwicklungs- und Testversion (Alpha).** Android-Client 0.2.8 (versionCode 10). Automatische VIS-2-Aktualisierung nach Projektspeicherung und verbesserte Positionssperre.

### VIS-Aktualisierung pro Tablet

Im ioBroker-Admin die Instanz tablet-manager.0 öffnen und den Reiter **VIS-Aktualisierung** auswählen. Für jedes gewünschte Tablet eine Zeile eintragen, beispielsweise:

| Gerätename | Automatik | VIS-2 Instanz | VIS-Projekt | Wartezeit (Sekunden) |
|---|---|---|---|---|
| Samsung | Ein | 0 | main | 5 |
| Teclast | Ein | 0 | main | 5 |

Die Namen müssen den tatsächlich unter **Geräte** konfigurierten Namen entsprechen. Speichern und schließen. Automatik ist ohne Konfiguration aus; die Wartezeit kann zwischen 1 und 120 Sekunden gewählt werden. Beim Schreiben der Projektdatei `vis-2.0/main/vis-views.json` meldet die ioBroker-Datei-Datenbank die Änderung. Der Adapter wartet auf das Ende der gewählten Ruhezeit und sendet nur an die zugeordneten Tablets mit aktuell passender VIS-2-Runtime-URL den vorhandenen Browser-Reload-Befehl. Die App lädt die aktuelle URL einschließlich Projekt und Ansichtsfragment, nicht die gespeicherte Startadresse. VIS kann durch eigene Navigation trotzdem eine andere Ansicht wählen, etwa wenn die bisherige Ansicht entfernt wurde.

Nur Projektspeicherungen zählen, nicht normale Geräte-/Sensorwerte, Bilddateien, fremde Projekte, Editoren oder Browser am PC. Es wird kein JavaScript-Adapter-Skript benötigt. Unterstützt werden die üblichen VIS-2-Runtime-Adressen `/vis-2/#Ansicht` (main) und `/vis-2/index.html?Projekt#Ansicht`. Bei einem nicht erreichbaren Tablet bleibt die letzte Änderung im Speicher bis zur nächsten erfolgreichen Abfrage dieser laufenden Tablet-Manager-Instanz; nach einem Adapter-Neustart werden keine alten Ereignisse nachgeholt. Fehlgeschlagene Reload-Befehle werden frühestens nach 30 Sekunden erneut versucht. Ein erfolgreicher Auftrag wird im Adapter-Log als `VIS auto refresh accepted (main)` protokolliert. Das bestätigt die API-Annahme, nicht den sichtbaren Ladeerfolg. Wenn die Dateiüberwachung nicht verfügbar ist, warnt der Adapter und setzt die übrigen Funktionen normal fort. Für die Aktualisierung genügt auch eine bereits installierte Client-Version mit Browser-Reload-Unterstützung.

### VIS-Ansicht gegen Verschieben sichern

Am Tablet das Vollbild mit Zurück verlassen, **Darstellung → VIS-Position fixieren** aktivieren und speichern. Die Einstellung ist weiterhin optional (standardmäßig aus); zunächst den Maßstab so wählen, dass alle gewünschten Widgets ins Bild passen. Zusätzlich zur nativen Scroll-/Überscrollsperre aus 0.3.1 wird bei aktivierter Option jetzt der äußere HTML-Scrollbereich mittels eines lokal eingebrachten, festen CSS-Stils (html/body, overflow hidden) gesperrt. Beim Abschalten wird nur dieser Stil entfernt. Nach vollständigem Seitenladen wird er bei aktivierter Sperre erneut angewendet. Keine Änderung der gespeicherten VIS-Dateien, kein Abfangen von Touchereignissen oder Zugriff auf app-interne Daten durch Webseiten. Fingerzoom ist bei aktiver Sperre ausgeschaltet, die Zoom-Einstellung bleibt ansonsten erhalten. Innere Widget-Scrollbereiche und Schieberegler bleiben von der absichtlichen Sperre ausgenommen. Je nach VIS-Layout, WebView-Version oder eigenem CSS können dennoch innere Bereiche scrollen. Falls Widgets abgeschnitten sind, Position entsperren und die Startskalierung anpassen.

Die neue Funktion wurde mit simulierten ioBroker-Dateiereignissen und Geräteverbindungen geprüft; die reale Dateiüberwachung sowie die Sichtprüfung und Widget-Bedienung auf den Android-Tablets müssen noch getestet werden. Ein signierter APK-Build erfolgt im vorhandenen automatischen GitHub-Workflow. Keine Änderung des Signaturschlüssels, der Startadresse oder des API-Tokens; bestehende App als Update installieren, nicht deinstallieren.

**0.3.1 – Entwicklungs- und Testversion (Alpha).** Android-Client 0.2.7 (versionCode 9). Optionaler Positions-Lock für die VIS-Hauptseite.

Unter **Darstellung → VIS-Position fixieren** wird der Haupt-WebView-Ausschnitt bei (0,0) gehalten. Diese Einstellung ist standardmäßig aus und wird pro Tablet gespeichert. Während der Sperre ist der Fingerzoom effektiv aus; die bisherige Fingerzoom-Einstellung bleibt gespeichert und gilt wieder, wenn die Sperre aufgehoben wird. Die gewählte Startskalierung und Schriftgröße bleiben wirksam. Die Schaltfläche **Standardwerte** stellt die Sperre ebenfalls zurück.

Zuerst die gewünschte Startskalierung wählen (z. B. 20 % oder die automatische Breitenanpassung). Erst wenn alle gewünschten Widgets sichtbar sind, die Position fixieren. Außerhalb des Ausschnitts liegende Inhalte können bei gesperrter Position nicht erreicht werden. Die Sperre wird nativ am Haupt-WebView umgesetzt: Touchereignisse werden nicht abgefangen; interne Scrollbereiche innerhalb der VIS und Widget-Bedienung (einschließlich Schieberegler) werden nicht absichtlich blockiert. Je nach Android-WebView kann beim Verschieben kurz eine Korrekturbewegung sichtbar sein; an den Geräten testen. Der Client führt keinen gesperrten Android-Kioskmodus ein. Neuer lesender Client-Datenpunkt: `info.webPositionLock` (gespeicherte Sperre).

**0.3.0 – Entwicklungs- und Testversion (Alpha).** Android-Client 0.2.6 (versionCode 8). Individuelle native WebView-Darstellung pro Tablet, einschließlich Startskalierung bis 300 %, Schriftgröße, Desktop-Anforderung und Fingerzoom. Der automatische Release-Workflow und der Download-QR-Code aus 0.2.9 sind enthalten.

### VIS-Darstellung einstellen

Vollbild mit Zurück verlassen und in der unteren Werkzeugleiste **Darstellung** öffnen. Alle Einstellungen sind lokal im Tablet Manager gespeichert und unabhängig pro Gerät. Sie verändern weder das VIS-Projekt noch dessen Dateien.

| Einstellung | Bedeutung | Standard |
|---|---|---|
| Fingerzoom ermöglichen | Native Zoom-Gesten der Android-WebView, wenn unterstützt | Aus |
| An Bildschirmbreite anpassen | WebView-Übersichtsmodus, bei weiten Webseiten; mit Startskalierung 0 kombinieren | Aus |
| Weiter Ansichtsbereich | HTML-Viewport-Metatag bzw. weiter Layout-Viewport | Aus |
| Startskalierung (%) | 0 = vom WebView berechnet; sonst 10–300 %, gilt als Anfangswert | 0 |
| Schriftgröße (%) | Nur Text-Zoom, unabhängig vom Seitenmaßstab; 50–200 % | 100 |
| Desktop-Ansicht anfordern | Desktop-User-Agent mit vorhandener Chromium-Version | Aus |
| Startzoom bei neuem Seitenaufruf | Experimentell erneutes Anwenden der Startskalierung bei vollständigem Hauptdokument-Ladevorgang | Aus |

**Beispiele:** Automatisches Anpassen: weiter Ansichtsbereich und An Bildschirmbreite anpassen aktivieren, Startskalierung 0, Text 100. Manuelle Darstellung wie bei einem älteren Dashboard: weiter Ansichtsbereich aktivieren und mit 20 %, 50 % oder 100 % testen. Bei Bedarf Fingerzoom und Desktop-Ansicht einschalten. **Standardwerte** stellt die ursprünglichen Einstellungen im Dialog wieder her; anschließend **Speichern**.

Die native Android-WebView verarbeitet die VIS wie bisher; bei normaler Darstellung keine JavaScript-Injektion oder CSS-Manipulation (Ausnahme ab 0.3.2: opt-in äußerer Scroll-Lock, siehe oben). Einstellungen für Viewport, Übersicht, Startskalierung und Desktop-User-Agent laden beim Speichern die aktuelle VIS-Seite erneut; unveränderte Einstellungen sowie reine Schrift-, Fingerzoom- oder Reset-Änderungen lösen keinen expliziten Reload aus. Die normale Startseitenlogik, Kamera, lokale API und HTTPS-Prüfung bleiben unverändert. Native WebView- und Webseitenbeschränkungen können die tatsächliche Skalierung begrenzen; 20 % bedeuten den nativen anfänglichen Zoomwert, nicht exakt 20 % der physischen Bildschirmgröße. Beim experimentellen Reset wird die Startskalierung beim Laden eines Hauptdokuments erneut gesetzt; reine SPA-/Hash-Navigation löst keinen vollständigen Seitenaufruf aus. Fingerzoom kann durch die VIS blockiert werden; der Desktop-User-Agent erzwingt keine feste Desktop-Auflösung.

Neue nur lesbare Client-Datenpunkte unter `tablet-manager.0.<Gerät>.info`: `webZoomEnabled`, `webOverview`, `webWideViewport`, `webInitialScale`, `webTextZoom`, `webDesktopMode`, `webResetZoom`. Sie melden gespeicherte Einstellungen, nicht den tatsächlich gemessenen aktuellen Zoom. Fully wird nicht verändert.

**0.2.9 – Entwicklungs- und Testversion (Alpha).** Client 0.2.5 (versionCode 7). Die neue Client-Versionsnummer dient der Prüfung der automatisierten Veröffentlichung; die Funktionen der App sind unverändert gegenüber 0.2.4.

### Automatische APK-Veröffentlichung

Seit 0.2.9 startet der signierte Workflow bei einem Push auf main mit Änderungen am Android-Client oder am signierten Workflow automatisch. Er führt die Adapter-Tests, simulierte Release-Prüfungen, die Java-Tests und den signierten Android-Build aus. Nur nach Erfolg wird eine noch nicht veröffentlichte Client-Version aus dem tatsächlich gebauten APK-Paket publiziert (`client-v0.2.5` bzw. aktuelle Client-Version). Bereits vollständig veröffentlichte Tags werden unverändert übersprungen; unvollständige Tags/Releases oder fehlgeschlagene Abfragen stoppen den Publish-Job. Eine ältere Version als ein bereits existierender Client-Tag wird nicht erneut als Latest veröffentlicht. Es werden ausschließlich Pushes auf main und bewusst ausgelöste manuelle Builds auf main akzeptiert; keine Signier-Secrets für Pull Requests. Der Publish-Job hat lediglich Schreibrecht auf Repository-Inhalte und erhält die APK als Artifact, nicht den Signaturschlüssel.

Änderungen ausschließlich am Adapter, README oder anderen Dateien außerhalb der Android-Pfade lösen keine APK-Veröffentlichung aus. Android-Client-Version und versionCode bei jedem neuen Client-Release erhöhen. Ein manuell gestarteter signierter Workflow ohne publish_release bleibt als Test-Build verfügbar. Wenn Automatik für einen späteren Client-Build noch nicht gewünscht ist, die Änderung nicht auf main pushen. Das öffentliche Latest-Release sollte eine Client-APK enthalten (weitere, reine Adapter-Releases nicht als Latest markieren), da QR-Code und Direktlink auf diese Datei zeigen.

**0.2.8 – Entwicklungs- und Testversion (Alpha).** Android-Client 0.2.4 (versionCode 6). Einstellungen speichern ohne unnötige VIS-Navigation; explizite Schaltfläche **Startseite öffnen**.

## VIS-Startadresse und Navigation

- Beim Speichern anderer App-Einstellungen bleibt die aktuell geöffnete VIS-Ansicht erhalten. Nur wenn eine gültige neue Startadresse eingegeben und gespeichert wurde, navigiert der Client dorthin. Wird eine Startadresse entfernt, wird nicht versucht, eine leere URL zu öffnen. Ein unverändert gespeicherter Startwert bleibt auch bei noch ausstehender WLAN-Verbindung erhalten.
- In der Werkzeugleiste **Startseite öffnen** wählen, um bewusst zur gespeicherten Startadresse zu navigieren. Bei nicht eingetragener Adresse bleibt diese Schaltfläche deaktiviert. Zum Zugriff im Vollbild einmal die Zurück-Taste drücken (bei schwarzer Überlagerung gegebenenfalls zuvor einblenden).
- Beim App-Start wird wie bisher die gespeicherte Adresse geladen. VIS-2 kann anschließend selbst die Ansicht wechseln: Die eindeutige Adresse ist beispielsweise `http://vis-host:8082/vis-2/index.html?Projekt#Ansicht`. Im VIS-2-Editor unter Seite → Optionen den gewünschten **Standard** festlegen. Diese Änderung im Client erzwingt keine Ansicht gegen die Navigation innerhalb der VIS.
- GitHub-Updateprüfung, Autostart, Kamera, Ladesteuerung und API bleiben unverändert.

### Erstes direktes Update von Client 0.2.3 auf 0.2.4 testen

Nach erfolgreichem Test-Build über den signierten Workflow auf main einen neuen Release (Option publish_release) mit Tag `client-v0.2.4` erstellen. Die installierte 0.2.3 am Tablet noch nicht mit ADB aktualisieren. Im Client 0.2.3 **Updates → Jetzt auf GitHub prüfen**: installiert 0.2.3, veröffentlicht 0.2.4, Update verfügbar. **Signierte APK herunterladen** öffnet den Browser. Android-Installation als Update bestätigen, ggf. den Browser für die Installation aus dieser Quelle vorübergehend zulassen. Keine Deinstallation. Danach App öffnen und Startadresse, API-Token (nicht öffentlich weitergeben), VIS, ioBroker-Verbindung und neue Startseiten-Schaltfläche prüfen. Wenn der Browser auf Android 7.1.1 den Download nicht schafft, mit signierter APK am PC und `adb install -r` auf dem üblichen Weg aktualisieren.

**0.2.7 – Entwicklungs- und Testversion (Alpha).** Android-Client 0.2.3 (versionCode 5). Optionaler GitHub-Updatecheck, direkter Download der signierten APK und Update-Diagnose in ioBroker. Android 7.1.1 bleibt die Mindestversion (API 25). Autostart und VIS-Navigation wurden in dieser Version nicht geändert.

## Android-App-Veröffentlichungen ohne App-Store

**Für Benutzer:** Die APKs werden unter [GitHub Releases](https://github.com/helfi9999/tablet-manager-android/releases) bereitgestellt, sobald der Maintainer einen Release veröffentlicht hat. Die erste Version mit der integrierten Updateprüfung muss einmalig als signiertes Update installiert werden.

- Im Client Vollbild mit der Zurück-Taste verlassen → **Updates**. Dort installierte Version, letzte geprüfte verfügbare Version und Status sehen.
- **Jetzt auf GitHub prüfen** startet eine manuelle Abfrage. Optional **Automatisch nach Updates suchen** einschalten (standardmäßig aus). In einer geöffneten App wird beim Start und anschließend frühestens nach 24 Stunden geprüft; nach Beenden/Neustart der Aktivität kann erneut geprüft werden. Der Schalter wird sofort gespeichert. Keine Hintergrunddienste, keine Push-Nachrichten.
- Bei neuer Version wird einmal je Version ein kurzer Hinweis angezeigt; die Schaltfläche **Update verfügbar** bleibt sichtbar, solange die Prüfung eine neuere Version meldet. Bei Vollbild kann man über die Zurück-Taste zur Schaltfläche zurückkehren. Die automatische Prüfung läuft nur bei geöffneter App.
- **Signierte APK herunterladen** öffnet die feste HTTPS-Downloadadresse des Releases im Browser. Android 7.1 benötigt einen funktionierenden Browser mit TLS und anschließend die Zustimmung zur Installation aus unbekannter Quelle (nur für die Installation erlauben und hinterher wieder deaktivieren). Bei neuerem Android ggf. dem verwendeten Browser die Installation aus dieser Quelle erlauben. Keine stille Installation und keine Installer-Berechtigung im Client. Alternativ die APK auf dem Rechner herunterladen und mit dem bestehenden Verfahren `adb install -r` installieren.
- **App nicht deinstallieren.** Gleicher Paketname und derselbe private Signaturschlüssel wie beim vorher installierten Build sind für ein Update mit Datenerhalt erforderlich. Bei Signaturfehler abbrechen; niemals durch Deinstallation umgehen. URL, Token und Einstellungen sollten beim Update erhalten bleiben.
- Die Abfrage nutzt ausschließlich die öffentliche HTTPS-API des GitHub-Projekts, prüft die letzten 30 Releases und berücksichtigt nur veröffentlichte nicht als Vorabversion markierte Client-Tags `client-vMAJOR.MINOR.PATCH` mit fertig hochgeladener Datei `Tablet-Manager-Client.apk` und erwarteter Downloadadresse. Keine Übertragung von Token, VIS-Adresse, Geräte-ID, Kamera- oder Akkuwerten an GitHub; der Server erhält als Teil normaler Netzwerkkommunikation die öffentliche IP und einen statischen User-Agent. Kein Zugriff auf beliebige Release-URLs, keine automatische Installation und keine Umgehung der Android-Signaturprüfung. Falls GitHub nicht erreichbar ist oder ein altes Tablet TLS-/Browserprobleme hat, ist der PC-Download weiterhin möglich.

### Update-Datenpunkte

Unter `tablet-manager.0.<Gerätename>.info` (alle lesend, nur eigener Client):

| Datenpunkt | Bedeutung |
|---|---|
| appVersion | Tatsächlich installierte Client-Version |
| latestAppVersion | Höchste passende veröffentlichte Version aus der letzten Prüfung; leer, wenn unbekannt |
| updateAutoCheck | Automatische Prüfung aktiviert |
| updateCheckStatus | notChecked / checking / available / current / noRelease / error |
| updateAvailable | true nur nach gültiger Prüfung einer neueren Version |
| lastUpdateCheck | Zeitpunkt der letzten beendeten Prüfung (Unix-ms), 0 noch nicht geprüft |

Werte gelten nur bei erreichbarem Gerät und entsprechendem Prüfstatus. Bei älteren Client-Versionen fehlen die Zusatzinformationen. Die verbleibenden Treiber und die Lade-/Displayautomatik bleiben unverändert.

### Für den Maintainer: signierte APK veröffentlichen (manueller Ablauf bis 0.2.8)

1. Adapter-/App-Quellcode mit erhöhten Adapter- und Client-Versionen sowie monoton steigendem Client-versionCode committen und auf `main` pushen. `npm test` vorab ausführen.
2. Unter Actions den bestehenden Workflow **Android Client APK (signiert)** manuell starten, Branch main. Das neue Kontrollkästchen `publish_release` standardmäßig **aus** lassen: Dadurch laufen Tests und Signatur-Build wie bisher, ohne öffentlichen Release.
3. Das signierte Artifact herunterladen und via `adb install -r` auf einem Tablet testen; nicht deinstallieren. Versions-, Token-, VIS- und Update-Dialog-Tests durchführen.
4. Erst nach erfolgreichem Test denselben Workflow bei unverändertem Commit mit `publish_release` **an** starten. Der separate Publish-Job erhält nur Schreibrecht für Repository-Inhalte, nicht die Signier-Secrets. Er veröffentlicht die APK unter einem neuen Tag `client-v0.2.3` (bzw. der aktuellen Client-Version) mit der festen Datei `Tablet-Manager-Client.apk`. Vorhandene Tags werden nicht überschrieben; bei einem unvollständigen Release erst dessen Zustand in GitHub manuell überprüfen.
5. Nun kann die APK ohne GitHub-Login aus dem öffentlichen Releases-Bereich heruntergeladen werden. Die App erkennt eine neuere veröffentlichte Version bei der nächsten manuellen/automatischen Prüfung, nicht schon beim Push des Quellcodes. Eine bereits installierte 0.2.3 meldet nach Veröffentlichung von 0.2.3 **current**; ein echtes Update von 0.2.3 auf eine spätere Version muss noch am Gerät getestet werden.

Die dauerhafte APK-Signatur erfolgt weiter mit den vorhandenen Repository-Secrets. Keine neuen Geheimnisse, kein Einchecken des privaten Schlüssels. Ab 0.2.9 automatische Veröffentlichung bei passenden Pushes auf main; siehe oben. Keine Google-Play-Veröffentlichung; Play-Anbindung wäre ein eigener späterer Schritt.

**0.2.6 – Entwicklungs- und Testversion (Alpha).** Neu: Android-Client 0.2.2 (versionCode 4) mit optionalem Start nach Tablet-Neustart und Vollbild beim App-Start. Die Admin-Filterkorrektur 0.2.5 bleibt erhalten. Kamera, Ladeautomatik und bisherige Treiber bleiben kompatibel.

## Start nach Neustart / Vollbild

Am Tablet in den App-Einstellungen:
- **Nach Tablet-Neustart starten**: standardmäßig aus. Nur bei bewusster lokaler Aktivierung. Auf Android 7–9 versucht der Client beim vollständigen Systemstart nach der Benutzerentsperrung die Aktivität zu öffnen. Falls der Hersteller dies verhindert, kann ein Start-Hinweis in den Benachrichtigungen dienen. Auf Android 10 und neuer erfolgt der Start wegen Androids Beschränkung für Aktivitäten aus dem Hintergrund über eine antippbare Benachrichtigung; kein Umgehen der Systemsperre. Android 13+ erfordert dafür die lokal erteilte Benachrichtigungsberechtigung. Ein ausgeschaltetes, gesperrtes oder zwangsbeendetes Gerät bzw. Herstellereinstellungen können den Start verhindern.
- **Beim App-Start im Vollbild öffnen**: unabhängig einstellbar, standardmäßig aus. Gilt beim nächsten Öffnen einer neuen App-Aktivität. Mit der Zurück-Taste kann Vollbild verlassen werden. Kein erzwungener Kiosk-Modus.
- Bei Start aus dem Boot-Hinweis oder direkt nach Boot wartet die App auf eine private WLAN-Verbindung, wenn diese noch nicht vorhanden ist, und lädt dann die gespeicherte VIS-Adresse. Die geöffnete App prüft alle fünf Sekunden ihre lokale REST-Verbindung und startet die API neu, wenn WLAN wieder verfügbar ist oder sich die WLAN-IP geändert hat. Nicht erreichbarer VIS-Webserver kann weiterhin eine Ladefehlermeldung verursachen; bei Wiederverbindung wird nicht beliebig eine gerade geöffnete Webansicht neu geladen.
- Kamera und REST-API bleiben wie vorher nur in der geöffneten App aktiv; keine Hintergrundaufzeichnung, kein Aufheben des Android-Sperrbildschirms.

Neue rein diagnostische Client-Datenpunkte unter `tablet-manager.0.<Gerät>.info`: `autoStartEnabled`, `autoStartMode` (`off`, `direct`, `notification`, `notificationBlocked`), `fullscreenOnStart`, `fullscreen`. Bei älteren Client-Versionen fehlen diese Werte. Fully Kiosk wird nicht geändert.

## Reguläres Update der bereits dauerhaft signierten APK

1. Adapter-Update entpacken, `npm test` (38 Tests), committen und nach GitHub pushen.
2. **Android Client APK (signiert)** manuell auf `main` starten. Unveränderten privaten Signaturschlüssel in den bestehenden Secrets verwenden. Der Workflow testet zusätzlich die reine Java-Startup-Policy.
3. Das signierte Artifact **Tablet-Manager-Client-signed** aus dem neuen Lauf herunterladen und in einen neuen Ordner entpacken. Zertifikatfingerabdruck mit dem früheren signierten Build vergleichen.
4. Beim Samsung, auf dem bereits die dauerhaft signierte Version installiert ist: `adb install -r <neue app-release.apk>`. **Nicht deinstallieren.** Bei Installation mit demselben Paketnamen und demselben Signaturschlüssel bleiben VIS-Adresse, API-Token, Kamera-/REST-Einstellungen und sonstige App-Daten normalerweise unverändert. Kein neuer Token nötig. Bei Signaturfehler abbrechen und die APK/den Schlüssel prüfen.
5. Adapter über GitHub aktualisieren. App öffnen, Startadresse und bisherige ioBroker-Verbindung überprüfen. Autostart und Vollbild optional aktivieren, danach Tablet normal neu starten und gegebenenfalls entsperren. Prüfen, ob App, VIS, Internet/WLAN (lokales Netz) und Datenpunkte wieder verfügbar sind.

**Tests:** 38 Node.js-Tests und Java-Tests für HTTP, FrameAnalyzer, LocalWakePolicy, TokenPolicy und StartupPolicy erfolgreich. Android-SDK-Build, regulärer Signatur-Update-Test mit bestehender Installation und realer Tablet-Neustart müssen auf GitHub und Samsung noch verifiziert werden.

---

**0.2.4 – Entwicklungs- und Testversion (Alpha).** Neu: Android-Client 0.2.1 (versionCode 3), optionales direktes Einblenden der App bei neuer Kamera-Bewegung, lokales Übernehmen eines vorhandenen API-Tokens und dauerhaft signierbarer Release-Build. Adapter-Protokoll und bisherige Geräte- und Ladeeinstellungen bleiben kompatibel.

## Direktes Einblenden

In den App-Einstellungen bei aktivierter Frontkamera optional **Bei Bewegung direkt einblenden** einschalten. Die App reagiert auf eine neu erkannte Bildänderung direkt im UI, unabhängig vom REST-Polling. Nach Ausblenden werden zur Vermeidung von Fehlalarmen durch die Bildschirm-/Belichtungsänderung die ersten 750 ms ignoriert. Alte Bewegungshaltewerte lösen kein direktes Einblenden aus. Das Ziel ist schnellere Reaktion; tatsächliche Zeit hängt von Bildrate, Licht und Tablet ab. Die ioBroker-Regeln zum automatischen Ausblenden bleiben wie bisher verantwortlich. Dies ist nur die schwarze App-Überlagerung, nicht das physische Aufwecken eines ausgeschalteten Android-Displays. Bei abgeschaltetem Client oder inaktiver/fehlender Kamera gibt es keine direkte Reaktion.

## Dauerhafte eigene APK-Signatur (einmalig)

Ab jetzt für dauerhafte Installationen ausschließlich die APK aus **Android Client APK (signiert)** verwenden. Dieselbe Paket-ID `de.tabletmanager.client`, derselbe eigene Schlüssel und aufsteigender versionCode ermöglichen reguläre Updates mit `adb install -r` und erhalten die App-Einstellungen (VIS-Adresse, Token, REST-, Kamera- und Helligkeitseinstellungen). Nicht vor regulären Updates deinstallieren. Die frühere, zufällige Debug-Signatur lässt sich ohne den ursprünglichen privaten Debug-Schlüssel nicht übernehmen. Deshalb ist beim einmaligen Wechsel auf die dauerhafte APK noch eine Neuinstallation nötig. Vorher VIS-URL und bisherigen Token privat sichern. In der neuen App unter **Vorhandenen API-Token übernehmen (optional)** den früheren Token eingeben; dadurch muss das Zugangsprofil in ioBroker nicht geändert werden. VIS-URL und gewünschte Schalter beim einmaligen Wechsel wieder eintragen. Das Token-Feld leer lassen, wenn der aktuelle Token erhalten bleiben soll.

### Signaturschlüssel außerhalb des Projektordners erzeugen

Die folgenden Schritte sind einmalig vom Repo-Eigentümer auszuführen. Ein vorhandener Produktionsschlüssel darf nicht neu erzeugt/ersetzt werden. Java `keytool` muss lokal vorhanden sein.

```bash
umask 077
mkdir -p "$HOME/.tablet-manager-signing"
chmod 700 "$HOME/.tablet-manager-signing"
keytool -genkeypair -storetype PKCS12 -keystore "$HOME/.tablet-manager-signing/tablet-manager.p12" -alias tablet-manager -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Tablet Manager"
```

Ein langes, eindeutiges Kennwort wählen; PKCS12 nutzt hier dasselbe Kennwort für Speicher und Schlüssel. Den Schlüssel und das Kennwort getrennt und sicher sichern. Nie in Git, Chat oder öffentliche Dateien hochladen. Der keystore ist nicht die APK; eine APK enthält nur den öffentlichen Signaturnachweis.

Im GitHub-Repository unter Settings → Secrets and variables → Actions → New repository secret zwei Secrets anlegen:

- `TABLET_MANAGER_KEYSTORE_BASE64`: Base64-Inhalt von `tablet-manager.p12`, ohne Zeilenumbrüche (z. B. lokal in PowerShell mit `[Convert]::ToBase64String([IO.File]::ReadAllBytes(...))` direkt in die Zwischenablage). Base64 allein verschlüsselt den Schlüssel nicht.
- `TABLET_MANAGER_KEYSTORE_PASSWORD`: Kennwort des keystores.

Der separate Workflow `.github/workflows/android-client-signed.yml` startet zunächst **manuell auf main** über Actions → Android Client APK (signiert) → Run workflow, erst nachdem beide Secrets vorhanden sind. Er testet HTTP, Kameraauswertung und lokale Wake-Policy, signiert den Release-Build auf dem Runner in einem temporären Verzeichnis, prüft die APK-Signatur und stellt das Artifact **Tablet-Manager-Client-signed** mit `app-release.apk` bereit. Der alte Debug-Workflow bleibt unverändert als Test-Rückfall, darf aber nicht für Updates der dauerhaft signierten App verwendet werden. Keine Pull-Request-Ausführung mit privaten Signierdaten. Den privaten Schlüssel niemals in Logs ausgeben. Den angezeigten öffentlichen SHA-256-Zertifikatfingerabdruck für spätere Release-Vergleiche notieren. Nur eigene, geprüfte Änderungen am main-Branch signieren. Die dauerhafte Nutzung hängt davon ab, dass der private Schlüssel nicht verloren oder kompromittiert wird.

**Tests:** 36 Node.js-Tests und die Java-Tests für HTTP-Protokoll, FrameAnalyzer, LocalWakePolicy und Token-Validierung erfolgreich. Android-SDK-Build, signierter GitHub-Workflow sowie direkte Reaktionszeit auf Samsung sind noch zu verifizieren.
---

**0.2.3 – Entwicklungs- und Testversion (Alpha).** Neu: Der eigene Tablet Manager Client 0.2.0 kann optional mit der Frontkamera lokale Helligkeit und Bewegung auswerten. Mindestversion Android 7.1 (API 25) bleibt unverändert. Für diese neue Funktion ist ein aktualisierter Android-Client nötig. Die übrigen Funktionen und die bisherigen externen ioBroker-Sensoren bleiben erhalten. App-Autostart und physisches Wecken eines schlafenden Android-Geräts sind nicht enthalten.

## Frontkamera einrichten

1. Adapter 0.2.3 installieren. Den bestehenden Android-APK-Workflow in GitHub Actions nach dem Push erfolgreich beenden lassen und den neuen Debug-Artifact herunterladen. Der Quellcode wird mit dem vorhandenen Workflow gebaut, dessen SDK-Einstellungen dieses Delta-Update nicht überschreibt.
2. App-Update installieren. Vorher VIS-URL und API-Token sicher notieren. Bei einer anderen Debug-Signatur kann Android ein direktes Update ablehnen; dann muss vor einer Neuinstallation die alte App deinstalliert werden (App-Einstellungen werden dabei gelöscht, neuer Token nötig). Erst nach gesichertem Zugang und funktionierender neuer APK neu installieren. Keine fremden APKs verwenden.
3. Tablet Manager Client öffnen. Unter **Einstellungen** die Option **Frontkamera: Bewegung und relative Helligkeit** aktivieren. Kameraberechtigung lokal erteilen. Empfindlichkeit (1–100, Standard 50) nach Beobachtung anpassen. Es erscheint ein kleiner Hinweis „Kamera freigegeben“, wenn die Kamera in der geöffneten App freigegeben ist. Die Kamera kann jederzeit über den Schalter in den App-Einstellungen wieder deaktiviert werden. Sie wird beim Verlassen der App freigegeben. Bei Kamerafehlern den Schalter einmal deaktivieren und wieder aktivieren; konkurrierende Kameranutzung anderer Apps beenden.
4. Unter ioBroker-Objekte die neuen Datenpunkte `tablet-manager.0.Samsung.info.cameraActive`, `cameraStatus`, `cameraBrightness`, `cameraMotion` beobachten. Die Kamera wärmt sich zunächst einige Sekunden auf. Wenn die App nicht erreichbar ist oder ihre Kamera keine gültigen aktuellen Daten liefert, wird kein alter Helligkeits- oder Bewegungswert für die Automatik benutzt. Entsprechend werden nicht verfügbare Werte als unbekannt (null) ausgewiesen.
5. Im Reiter **Helligkeit** auswählen: Gerätename Samsung, Betriebsart Automatisch, Sensorquelle Tablet-Frontkamera. Kein externer Datenpunkt nötig. Die Grenzwerte gelten jetzt als relative Kamerahelligkeit von 0 bis 100 (z. B. dunkel bei 25, hell bei 60). Die Displayhelligkeit kann separat frei von 1–100 % gewählt werden.
6. Im Reiter **Bewegung / Bildschirmschoner** auswählen: Samsung, Automatisch, Sensorquelle Tablet-Frontkamera, gewünschte Wartezeit (z. B. 60 Sekunden). Kein externer Sensor nötig; die Option Sensor invertieren gilt nur externen Sensoren. Bewegungen werden rund 15 Sekunden gehalten, damit sie bei der Abfrage erkannt werden können. Für erreichbar aktive Kamera-Bewegungsautomatik verkürzt sich das Geräteabfrageintervall auf standardmäßig 3 Sekunden (Einstellungen: 2–10 Sekunden, normales Intervall gilt außerhalb des Kamerabetriebs).

Die Auswertung verwendet nur eine grobe Luminanz-Stichprobe von 24 × 18 Punkten ca. zweimal pro Sekunde, mit geglättetem Helligkeitswert und Vergleich aufeinanderfolgender Stichproben. Gleichmäßige Belichtungsänderungen werden soweit möglich herausgerechnet. Es werden keine Bilder, Videos, Gesichter oder Audio gespeichert/übertragen; die numerischen Ergebnisse gehen ausschließlich über die bestehende authentifizierte lokale REST-Schnittstelle. Es gibt keinen REST-Befehl, der die Kamera einschalten oder Bilder abrufen kann. Vorschaupuffer befinden sich nur während der Verarbeitung im Speicher. Die Kamera ist standardmäßig deaktiviert und wird nur bei lokaler Freigabe und geöffneter App verwendet.

**Grenzen:** Die Kamera liefert keine kalibrierte Lux-Messung, sondern eine relative Bildhelligkeit, die von Belichtungsautomatik, Blickrichtung und Tablet-Display beeinflusst wird. Bewegungserkennung vergleicht Bildänderungen, erkennt keine Personen oder verlässliche Präsenz. Dunkelheit, Gegenlicht, wechselnde Beleuchtung und automatische Belichtung können zu ausbleibender oder falscher Erkennung führen. Die Kamera benötigt zusätzliche Energie. Beim Samsung Android 7.1.1 verwenden wir die kompatible ältere Android-Kamera-API; tatsächliche Treiber-Kompatibilität und Bildrate sind am Gerät zu prüfen. Ausblenden bleibt die schwarze App-Überlagerung; echtes Android-Display-Aus und automatisches Aufwecken werden nicht unterstützt.

**Tests:** 36 automatisierte Node.js-Tests und der reine Java-Test `FrameAnalyzerTest` erfolgreich. Vollständiger Android-SDK-Build und Prüfung an Samsung-Hardware stehen noch aus; die bisherige funktionierende APK kann bis zum erfolgreichen Build weitergenutzt werden. Die bisherige externe Sensor-Konfiguration bleibt kompatibel.

---

**0.2.2 – Entwicklungs- und Testversion (Alpha).** Neu: individuelle Helligkeits- und Bildschirm-Automatik mit ausgewählten externen ioBroker-Sensoren. Ladesteuerung aus 0.2.1 bleibt erhalten. Android-App 0.2.0 und GitHub-Build-Workflow bleiben unverändert.

## Helligkeitssteuerung (ab 0.2.2)

Im Reiter **Helligkeit** optional eine Zeile pro Tablet hinzufügen. Standard ohne Zeile bzw. im Modus Manuell: Der Datenpunkt `display.brightness` bleibt normal schreibbar, es gibt keine Automatik. Für Automatisch den exakten Gerätenamen und einen numerischen ioBroker-Helligkeits-Datenpunkt in Lux wählen (z. B. Zigbee-Lux-Sensor). Beispielwerte sind frei änderbar:

| Einstellung | Beispiel |
|---|---:|
| Dunkel bei kleiner/gleich | 30 lx |
| Hell bei größer/gleich | 100 lx |
| Displayhelligkeit dunkel | 20 % |
| Displayhelligkeit hell | 80 % |

Zwischen den zwei Lux-Grenzen wird der zuletzt ermittelte Sollwert beibehalten, damit schwankende Messwerte kein ständiges Umschalten verursachen. Nach Start oder ungültiger Messung wird zunächst kein Sollwert festgelegt, solange der Sensor zwischen beiden Grenzen liegt. Die Automatik akzeptiert Helligkeitswerte von 1–100 %, untere Lux-Grenze kleiner als obere, Dunkel-Helligkeit kleiner/gleich Hell-Helligkeit. Manuelle Befehle bleiben möglich, können aber bei aktivierter Automatik bei der folgenden automatischen Abfrage überschrieben werden. Für dauerhafte manuelle Steuerung auf Manuell umstellen.

## Bewegung / Bildschirmschoner (ab 0.2.2)

Im gleichnamigen Reiter eine Zeile pro Tablet anlegen und optional Automatisch wählen. Es wird ein externer ioBroker-Boolean-Datenpunkt für Bewegung oder Präsenz benötigt. `true` bedeutet Bewegung; für umgekehrte Melder gibt es die Option Sensor invertieren. Eine Wartezeit von 10 bis 86400 Sekunden (Standard 60) einstellen.

- Bei Bewegung wird die Anzeige eingeblendet. Sensoränderungen lösen eine zeitnah gebündelte Tablet-Abfrage aus; die reguläre Abfrage bleibt als Rückfall erhalten.
- Wenn der Sensor keine Bewegung mehr meldet, wird ab der ersten gültigen Feststellung die Wartezeit gezählt. Danach startet bei Fully Kiosk der Bildschirmschoner (`display.screensaver=true`); beim eigenen Android-Client erscheint die schwarze Überlagerung (`display.blank=true`).
- Die Zeit bis zum Ausblenden kann durch das Abfrageintervall und Kommunikationsdauer länger als der eingestellte Wert sein. Wird ein bestätigter Bildschirmschoner manuell eingeblendet/durch Antippen beendet, startet bei erkannter Rückmeldung eine neue Wartezeit.
- Manuell (Standard): keine automatische Bildschirmsteuerung. Die bisherigen Display-Datenpunkte funktionieren weiter. Regeln anderer Adapter für dasselbe Tablet deaktivieren, wenn unsere Automatik gewählt wird.

**Wichtig:** Der Android-Client muss geöffnet und erreichbar sein. Seine Überlagerung ist kein physisches Ausschalten oder Wecken des Displays aus dem Android-Ruhezustand. Integrierte Bewegungserkennung per Kamera, Auslesen des geräteeigenen Lux-Sensors, App-Autostart und iOS-Unterstützung sind noch nicht umgesetzt. Die Automatik nutzt bestätigte Sensor-Datenpunkte aus ioBroker (gültiger Typ, `ack=true`, gute Qualität); ein Sensor, der offline geht, ohne dass sein Adapter den Datenpunkt als ungültig markiert, kann nicht zuverlässig als ausgefallen erkannt werden. Bei fehlenden/ungültigen Sensordaten oder nicht erreichbarem Tablet wird keine automatische Änderung ausgelöst. Die Steuerung setzt eine gültige Rückmeldung des Tablets voraus und wartet nach Befehlen auf spätere Bestätigung; derselbe noch unbestätigte Befehl wird höchstens einmal pro Minute erneut versucht.

### Neue Diagnose-Datenpunkte

Unter `tablet-manager.0.<Gerätename>.automation`:
- `brightnessMode`, `lux`, `brightnessTarget`, `brightnessStatus`
- `motionMode`, `motionDetected`, `idleSeconds`, `motionStatus`

Statuswerte u. a. `manual`, `auto`, `waitingForSensor`, `waitingForIdle`, `withinBand`, `waitingForReadback`, `awaitingReadback`, `tabletOffline`, `commandError`, `unsupported`, `waiting`, `inactive`. Alle Diagnose-Datenpunkte werden nur gelesen, die Konfiguration erfolgt im Admin.

**Update:** Delta-ZIP wie bei 0.2.1 im übergeordneten Entwicklungsverzeichnis entpacken, `npm test` (32 Tests), committen, pushen, Adapter über GitHub aktualisieren. Keine neue APK erforderlich. Getestet mit simulierten Sensoren und Treibern; die neuen Automatiken sind noch nicht auf realen Geräten verifiziert.

---

**0.2.1 – Entwicklungs- und Testversion (Alpha).** Neu: individuelle Ladesteuerung für Fully Kiosk und Tablet Manager Client. Die Android-App 0.2.0 bleibt unverändert. Die bisherige Admin-Schema-Warnung wegen fehlendem `i18n` wird adressiert.

## Display vollständig ausschalten – Fernkonfiguration (ab Adapter 0.3.11 / Client 0.3.8)

Einmal lokal am Tablet **Fernkonfiguration über ioBroker erlauben** und **Display-Aus-Fernkonfiguration erlauben** aktivieren. Kamera, lokales Aufwecken, Benachrichtigungen, geeigneter Android-Timeout (z. B. 15 s) und keine sichere Displaysperre sind Voraussetzungen für das Aktivieren. Diese Android-Einstellungen bleiben lokal, es werden keine neuen Berechtigungen angefordert. Das Tablet muss beim Ändern sichtbar sein. Aktivierung gilt ab dem nächsten neuen Schwarzbild-Zyklus, nicht mitten in einem REST-Aufruf. Bei ausgeschaltetem Display zunächst aufwecken.

Im Adapter unter Tablet-Einstellungen den betreffenden Gerätenamen und „Display vollständig ausschalten (experimentell)“ mit Ein/Aus auswählen oder über die Objekte den booleschen Datenpunkt `display.physicalSleepEnabled` mit ack=false schreiben. Beispiel Terminal: `iobroker state set tablet-manager.0.Teclast-M65.display.physicalSleepEnabled true`. Kontrolle: `info.physicalSleepEnabled`, `info.physicalSleepRemoteAllowed`, `info.physicalSleepArmed`, `info.physicalSleepStatus`, `info.androidScreenTimeoutSeconds` (nur lesen). Die tatsächliche Aufweckfunktion bleibt experimentell.

## Ladesteuerung (ab 0.2.1)

Im ioBroker Admin unter **Instanzen → tablet-manager.0 → Ladegerät** je Tablet eine Zeile hinzufügen. Den exakten Gerätenamen aus dem Reiter Geräte eintragen (z. B. Samsung). Eine eigene schaltbare Steckdose mit einem les- und schreibbaren Boolean-Datenpunkt auswählen. Beispielwerte (frei änderbar): Einschalten bei 25 %, Ausschalten bei 80 %. Die untere Grenze muss in der Automatik kleiner als die obere sein.

| Betriebsart | Verhalten |
|---|---|
| Aus (Standard) | Keine Steuerung, die Steckdose bleibt unverändert. |
| Automatisch | Akku kleiner/gleich unterer Grenze: einschalten; Akku größer/gleich oberer Grenze: ausschalten. Zwischen den Grenzen bleibt der Zustand erhalten. |
| Manuell | Keine Akkuautomatik. Über den Datenpunkt `tablet-manager.0.Samsung.charger.power` (oder eine VIS-Schaltfläche darauf) kann die Steckdose ein- und ausgeschaltet werden. Akku-Grenzen werden ignoriert. |

Jedes Gerät kann eine eigene Betriebsart und eigene Grenzen haben. Die Werte werden im Reiter Ladegerät gespeichert; die Instanz übernimmt diese beim Neustart. Eigene Datenpunkte im Kanal `charger`:

- `mode`, `minBattery`, `maxBattery`, `switchId`: aktuelle Konfiguration (lesen).
- `power`: bestätigter Zustand des Steckdosen-Datenpunkts; nur in Manuell schreibbar. Bei fehlender Bestätigung oder unterbrochener Verbindung zur Steckdose kann der Wert unbekannt (`null`) sein. Die Rückmeldung erfolgt spätestens bei der nächsten regulären Abfrage, sofern die Steckdose bestätigt.
- `status`: `off`, `auto`, `manual`, `waitingForBattery` (keine gültige aktuelle Akkuinformation), `awaitingConfirmation` (Schaltbefehl ausstehend), `invalidSwitch`, `switchUnavailable`, `switchError`, `manualCommandRejected`, `waiting` oder `inactive`.

Die Automatik verwendet ausschließlich den bei der aktuellen erfolgreichen Tablet-Abfrage gemeldeten Akkustand. Standardmäßig wird bei Ausfall oder ungültigen Werten der Steckdosen-Zustand nicht automatisch geändert. Manuell ist auch bei ausgeschaltetem/nicht erreichbarem Tablet möglich, wenn die Steckdose einen gültigen bestätigten Zustand meldet. Der Adapter schreibt Schaltbefehle mit `ack=false` und wartet auf die Bestätigung durch den Steckdosen-Adapter. Bei Beenden, deaktivierten Geräten oder fehlender Konfiguration wird die Steckdose nicht umgeschaltet. Schaltbefehle können bei fehlgeschlagenen/zeitverzögerten Rückmeldungen unbestätigt bleiben.

**Notladung ab 0.3.10:** Im Reiter Ladegerät je Tablet die Spalte „Notladung (Min., 0 = aus)“ einstellen, z. B. 10 Minuten. Standard 0: bisheriges Verhalten unverändert. Nur in Automatik aktiv. Ab der ersten fehlgeschlagenen Tablet-Abfrage läuft die Wartezeit; bei der nächsten fehlgeschlagenen Abfrage nach Ablauf der Zeit wird die Steckdose eingeschaltet, sofern ihr Zustand gültig und bestätigt ist. Eine erfolgreiche Abfrage oder ein Adapter-Neustart setzt den Zeitgeber zurück. Bei Wiederverbindung gelten die normalen Akkugrenzen mit aktuellen Werten; zwischen den Grenzen bleibt die Steckdose an, bis die obere Grenze erreicht wird. Bei dauerhaft fehlender Verbindung kann die Steckdose dauerhaft an bleiben. Der Datenpunkt `charger.offlineChargeActive` zeigt die aktive Regel, nicht den bestätigten Schaltzustand; diesen zeigt `charger.power`. `charger.offlineChargeMinutes` zeigt die konfigurierte Wartezeit. `charger.status` meldet `offlineWaiting` oder `offlineCharging`, bei unbestätigten Befehlen weiterhin `awaitingConfirmation` bzw. den jeweiligen Steckdosenfehler.

**Voraussetzungen:** Eine geeignete einzeln schaltbare Steckdose pro Tablet (z. B. über Zigbee, Shelly oder MQTT), deren Boolean-Schaltzustand tatsächlich bestätigt wird. Keine gemeinsam genutzte Steckdose innerhalb der Instanz und keine konkurrierenden automatischen Laderegeln für dieselbe Steckdose (z. B. im alten fully-tablet-control-Adapter). Die Steckdosen-Regelung ist keine Hardware-Schutzschaltung. Die optionale Notladung nutzt keinen alten Akkustand. Vor dauerhafter automatischer Nutzung die Schaltfunktion und die Rückmeldung an der tatsächlichen Steckdose beobachten. Nur geeignete unbeschädigte Ladegeräte einsetzen.

**Update:** Delta-ZIP im übergeordneten Projektverzeichnis entpacken; Git- und Android-Workflow-Dateien bleiben unverändert. `npm test` ausführen, Änderungen committen und nach GitHub pushen. Anschließend den ioBroker-Adapter erneut über die GitHub-URL installieren. Für 0.2.1 muss keine neue Android-APK gebaut oder installiert werden. Die neuen Laderegeln wurden mit simulierten Geräten und Steckdosen getestet, noch nicht mit einer realen Steckdose.

---

**0.2.0 – Entwicklungs- und Testversion (Alpha).** Neu: Der eigene Tablet Manager Client für Android ab 7.1 (API 25), ohne Fully-PLUS-Lizenz. Fully Kiosk bleibt als separater Treiber unterstützt. Der neue Client läuft lokal ohne Cloud oder weitere ioBroker-Adapter.

## Update 0.2.0 und Android-Client

- Der bestehende Adapter und die Fully-Datenpunkte bleiben erhalten.
- Neu: der Treiber **Tablet Manager Client**, Quellcode unter `android-client/` und ein GitHub Actions-Workflow, der eine Debug-APK erzeugt.
- Die Android-App ist ORIGINAL und nutzt Android WebView; sie ist weder Fully Kiosk noch FreeKiosk.
- Unterstützt: VIS-Start-URL, Browsernavigation/Reload, App-Helligkeit (1–100 %), lokales Ausblenden der Anzeige, Sprachausgabe, Batterie/Temperatur/Netzteil/Modell/Android-Version und physischer Display-Status (nur lesen). Schwarzes Ausblenden ist KEIN physisches Ausschalten des Displays. Die App muss im Vordergrund geöffnet bleiben. Es ist noch kein abgesperrter Kiosk-Modus, kein Autostart und keine Kamera/Bewegungserkennung, kein MQTT, kein FreeKiosk und keine automatische Ladesteuerung implementiert.
- Ziel: Android 7.1+, kostenlos; veraltete Android-Versionen nur im geschützten Heimnetz nutzen. Alte WebView-Versionen können moderne VIS-Projekte einschränken.
- Android-Code und Debug-APK noch nicht im Android-SDK bzw. auf einem echten Gerät verifiziert; Java-HTTP-Protokoll und ioBroker-Treiber separat getestet.
- Für den ersten Test weiterhin Fully installiert lassen und neue Geräte-ID, z. B. `Samsung-Client`, verwenden. Nicht beide Apps gleichzeitig automatisiert steuern.

### Update im bestehenden Git-Repository

Im vorhandenen Projektverzeichnis muss vor dem Update ein sauberer Git-Status vorliegen. Das Update-ZIP enthält den aktualisierten Ordner `ioBroker.tablet-manager`. Entpacke es im **übergeordneten Verzeichnis** des Projekts. Das vorhandene `.git` bleibt erhalten. Dann im Projektordner:

```bash
npm test
git add .
git commit -m "Add Tablet Manager Android Client v0.2.0"
git push origin main
```

Der Workflow **Android Client APK** unter **Actions** wird nach dem GitHub-Push für die neuen Android-Dateien automatisch gestartet. Nach erfolgreichem Build den Artifact **Tablet-Manager-Client-debug** herunterladen, ZIP entpacken und `app-debug.apk` aus eigener vertrauenswürdiger Quelle auf das Tablet kopieren und installieren. Der GitHub-Build ist noch ungetestet; gegebenenfalls Fehlermeldung im Actions-Protokoll prüfen. Der Debug-Build ist für Tests, nicht für Veröffentlichung. Unterschiedliche temporäre Debug-Signaturen können bei Updates zur Neuinstallation (und Verlust der App-Einstellungen) zwingen; für dauerhafte Updates einen eigenen Keystore sicher verwalten.

### Android-App einrichten

1. App **Tablet Manager Client** öffnen. Unter Einstellungen die lokale HTTP/HTTPS-URL der VIS/ VIS-2 eingeben; REST-Steuerung aktivieren.
2. Die App zeigt WLAN-Adresse und zufällig erzeugten API-Token; diesen nur vertraulich im eigenen ioBroker speichern. Standardport **8765**. Die Schnittstelle bindet nur an die private IPv4-Adresse der aktiven WLAN-Verbindung; HTTP ist nicht transportverschlüsselt, keine Internet-Portfreigaben. Die Steuerung stoppt, sobald die App in den Hintergrund wechselt.
3. Auf der ioBroker-Instanz einen neuen Geräte-Eintrag **Samsung-Client** anlegen: Treiber Tablet Manager Client, IP des Tablets, Port 8765 (statt Standardwert 2323 für Fully), Protokoll HTTP, Anmeldung API-Token, separates Zugangsprofil. API-Modus ist beim Client irrelevant.
4. Zugangsprofil mit dem App-Token füllen; speichern, Verbindung prüfen. Kein PLUS-Abo erforderlich.
5. Die bisherigen Fully-Geräte unverändert lassen. Wenn die neue App auf demselben Tablet läuft, konkurrierende Steuerung des alten Adapters deaktivieren.

Der Client unterstützt `display.blank` (schwarze Anzeige, zum Aufwecken antippen), `display.brightness` (1–100 Prozent, App-Fensterhelligkeit), `display.power` (nur tatsächlicher interaktiver Zustand, nicht schreibbar), `info.androidVersion`, `info.batteryTemperature` und die Standardbrowser-/Info-Befehle. Noch vorhandene Datenpunkte anderer Treiber können bei einer Umbenennung/Umstellung erhalten bleiben, daher für die Testinstallation separate Gerätenamen wählen.

### API-Vertrag Version 1

Authentifizierung: `Authorization: Bearer <Token>`. `GET /api/status` liefert JSON mit `apiVersion:1`, Modell, Versionen, Akku, Netzteil, Temperatur, App-Helligkeit, Bildschirmstatus, Ausblendung, URL. `POST /api/command` erwartet JSON `{"command":"display.blank","value":true}`. Unterstützt nur freigegebene Kommandos, kein beliebiger Shell-/JS-Zugriff. Unbekannte Routen, falsche Zugangsdaten, zu große Bodies und Chunked-Encoding werden abgewiesen.

### ioBroker-Update installieren

Nach Backup, erfolgreichen Tests und Push:

```bash
iobroker url https://github.com/helfi9999/ioBroker.tablet-manager tablet-manager
```

Die bestehende Instanz wird weiterverwendet; keine zweite Instanz anlegen. Versionsnummer und Konfiguration prüfen. Quelle für andere Installationen: eigene GitHub-URL verwenden.

---

## Dokumentation der Grundversion 0.1.0 (Fully Kiosk)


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
Später: Apple iOS/iPadOS, abhängig von den verfügbaren Systemfunktionen.
1.0: Hardware- und Integrationstests, Migration, Veröffentlichung nach Repository-Prüfung.
