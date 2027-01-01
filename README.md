# Tablet Manager for ioBroker

![Tablet Manager](admin/tablet-manager.png)

Local tablet management with independent device drivers for Fully Kiosk Browser and the dedicated Android Tablet Manager Client. The adapter runs independently of other tablet adapters and does not migrate their data points automatically. No iOS/iPadOS client is currently supported.

[German user guide and historical release notes](docs/README.de.md) · [Android client source and releases](https://github.com/helfi9999/tablet-manager-android)

## Features

- Multiple tablets in a single instance, each with its own address, driver and credential profile.
- Connection monitoring, battery level, display controls, browser navigation and text-to-speech (depending on device capabilities).
- Dedicated socket control for charging, including automatic battery thresholds and manual operation.
- Automatic brightness and motion-based display control with external sensors or the Android client's front camera.
- Optional VIS-2 refresh per tablet after project saves, with debouncing and offline recovery.
- Read and selectively transfer supported settings to the dedicated Android client. Reading settings does not change devices.
- Independent polling per tablet, serialized commands, encrypted credential profiles and no external telemetry.

## Requirements

- Node.js 22 or newer, ioBroker js-controller 6.0.11 or newer and Admin 7.6.20 or newer. This is a compatibility change from 0.3.7.
- Fully Kiosk Browser with a PLUS license and Remote Administration enabled, or the dedicated Android Tablet Manager Client.
- A trusted local network connecting the ioBroker host and the tablets.
- A trusted certificate when HTTPS is used.

## Installation and configuration

Once the adapter is available in the ioBroker beta or stable repository, select Tablet Manager in Admin's Adapters view and create an instance. Back up your ioBroker installation and avoid competing display or charging rules from other adapters.

1. On the tablet, enable the relevant local device API. For Fully Kiosk, Remote Administration normally uses port 2323. The Tablet Manager Client uses HTTP port 8765 and an API token displayed by the app.
2. In Admin, open the adapter instance. On **Credentials**, enter the password or token for each needed profile. Reuse a profile only for tablets that share the same credentials.
3. On **Devices**, add the tablet name, host address, driver, port, protocol and appropriate authentication settings. For Fully Kiosk, select the API format supported by the installed version.
4. Save your changes and start the instance. Use **Test connections** to check the saved configuration. Confirm the tablet's `info.online` state before configuring automations.
5. Optionally configure Charger, Brightness, Motion, VIS refresh and Tablet settings tabs. These features are opt-in. Test one tablet before configuring more devices.

Removing or disabling a tablet leaves its existing data points in place but marks it offline at adapter startup. Changing its name may create a new device ID.

## Android client

The Android app is maintained separately. Download the signed APK under **Assets** on the [Android Client 0.3.8 pre-release page](https://github.com/helfi9999/tablet-manager-android/releases/tag/client-v0.3.8). See [all Android client releases](https://github.com/helfi9999/tablet-manager-android/releases) for other versions. The client is optional when using Fully Kiosk.

[![Android Client 0.3.8 release QR code](docs/Tablet-Manager-Download-QR.png)](https://github.com/helfi9999/tablet-manager-android/releases/tag/client-v0.3.8)

Use the supported install/update procedure of Android. Existing installations through client version 0.3.0 require the signed transitional client 0.3.1 from the [historical client releases](https://github.com/helfi9999/ioBroker.tablet-manager/releases) before switching to the separate client repository. Do not uninstall the existing client simply to update it.

The app supports local camera processing, a black overlay, optional VIS position lock and recovery after connection loss. Android permissions and foreground operation may be required. Camera estimates are relative, not lux; they cannot wake a physically sleeping Android tablet. Images are not stored or transferred by the camera automation.

## Automation

### Charging

Configure a dedicated writable boolean socket for each tablet. Automatic mode switches on at or below the lower battery threshold and off at or above the upper threshold. Between the two limits, it retains the current state. By default, invalid or stale battery data cannot trigger switching. Optional per-tablet offline charging (0 = disabled, 1–1440 minutes) switches on only after continuously failed tablet requests for the selected duration. Brief outages reset on recovery; the countdown starts at the first failed poll and restarts on adapter restart. It never uses stale battery values to switch off. Once the tablet returns, normal threshold control resumes with fresh battery values; if between thresholds, charging continues until the upper threshold is reached. If the tablet never returns, the socket may stay on indefinitely. This is not a hardware battery protection function. Use a dedicated compatible charger and test confirmation before enabling. Manual mode uses the `charger.power` data point; Off leaves the socket unchanged. Avoid conflicting rules.

### Brightness and motion

Use an external lux sensor or the Android client camera for automatic brightness. Configure dark and bright thresholds and target brightness values. In manual mode use `display.brightness`. Motion automation may use an external boolean state or the client camera. Motion reveals the display; after the configured idle delay, the Fully screensaver or the client black overlay is activated. A black overlay is not the same as physically powering off the display.

### VIS-2 refresh and remote settings

Select the exact tablet and VIS-2 instance/project. Only a save for the matching currently displayed project triggers a reload after the quiet period. Normal state updates do not cause reloads. Offline devices retry while the adapter remains running.

The **Tablet settings** tab supports reading values from client version 0.3.0 or above. Enable remote configuration locally in the app before using it. Read first, then select only the desired setting changes, save the configuration, and press the transfer button. Changes are never automatically applied at adapter startup, and offline clients are not retried. Uncheck or remove applied rows afterwards.

## Data points

Example device prefix: `tablet-manager.0.hall` (the actual ID depends on the configured name). Driver-dependent states are only exposed where supported.

| Relative state | Meaning |
| --- | --- |
| `info.online` | Whether the device is reachable |
| `info.driver` | Driver identifier |
| `info.batteryLevel` | Battery percentage |
| `info.plugged` | Charging cable connected |
| `info.model`, `info.appVersion` | Device and app information |
| `info.lastSeen` | Last successful contact |
| `info.lastError`, `info.commandResult` | Operation diagnostics |
| `display.power`, `display.brightness` | Display control |
| `display.screensaver`, `display.blank` | Driver-specific screen saver or black overlay |
| `browser.url`, `browser.reload` | Browser navigation and reload |
| `browser.foreground` | Bring browser to foreground |
| `commands.speak`, `commands.refresh` | Text-to-speech and refresh |
| `charger.power` | Confirmed dedicated socket switch (if configured) |
| `charger.offlineChargeMinutes`, `charger.offlineChargeActive` | Configured delay and whether the offline rule is active (not confirmation of socket power) |

`info.connection` at instance level is true if at least one configured tablet is online. Offline devices retain their last valid data; always check device reachability before using these values for automation.

Example in the ioBroker JavaScript adapter:

```js
setState('tablet-manager.0.hall.display.power', true, false);
setState('tablet-manager.0.hall.display.brightness', 45, false);
setState('tablet-manager.0.hall.browser.reload', true, false);
```

## Security

Credential profiles use ioBroker encrypted/protected native settings. HTTP does not encrypt credentials in transit; use a trusted local network and prefer HTTPS when supported. Do not expose tablet APIs directly to the internet, and never commit real passwords, API tokens or signing keys. The adapter preserves TLS certificate validation. Browser URLs and network information in data points may be sensitive; configure appropriate ioBroker access rights.

## Development

The adapter uses JavaScript (CommonJS) and has no build step. The unit tests use mocked ioBroker and device responses; they do not replace tests against real hardware and a running controller.

```bash
npm run lint
npm test
```

CI tests Node.js 22, 24 and 26 on Linux and Windows. Pushing a matching `v`-prefixed version tag triggers npm Trusted Publishing after tests pass and creates a GitHub release. The maintainer must configure the trusted publisher before pushing a release tag. The integration test starts a temporary controller without tablet hardware.

## Changelog

### 0.3.13 (test build)

- New **Diagnostics** tab: select an active Tablet Manager Client 0.3.10+ to request its last 300 local diagnostic entries. Enable **Diagnoseabruf über ioBroker erlauben** in the app first (off by default). Read-only and independent of remote configuration. No wake command, background access expansion, automatic polling, or persistent diagnostic state/file in ioBroker.
- The Admin view provides escaped, selectable text and a browser-local .txt download link; if the browser blocks this link, copy the displayed text to a text file. Only the current request is displayed; select another tablet (or the empty choice and then the original tablet) to request a fresh snapshot. Trusted local network only: the existing REST API uses HTTP.

### 0.3.12 (2026-12-27)

- Correct the role of read-only display power states and provide all eleven recommended object name translations, including existing objects. No change to device commands, automations or Android Client 0.3.8.

### 0.3.11 (2026-12-26)

- Experimental physical display-off configuration with Client 0.3.8. A separate local opt-in is required in addition to normal remote configuration; no permission or Android system settings can be changed remotely. Use Tablet settings or write boolean `display.physicalSleepEnabled` (ack=false). Client must be visible; enabling takes effect on the next new blank cycle. Wake the tablet first if already asleep. Read-only diagnostics include enabled preference, separate grant, armed state, sleep status and Android timeout. No change to charging or wake behavior.

### 0.3.10 (2026-12-24)

- Add optional per-tablet offline charging in automatic mode, with a configurable delay, warning, and confirmed socket status. Existing installations remain unchanged until enabled.

### 0.3.9 (2026-12-20)
- Retry a transient Android Client status read once after 350 ms, with a second request timeout capped at 3 seconds. Authentication and malformed response errors are not retried. Commands and remote settings writes are never replayed.
- Explicitly close Client HTTP connections and report safe network error codes and operation context, without logging credentials or response contents. Devices still go offline after unsuccessful status reads; no stale data is marked newly confirmed.

### 0.3.8 (2026-12-20)
- Update the minimum supported Node.js, Admin and js-controller versions and development test dependency.
- Use ioBroker-managed lifecycle timers and complete Admin responsive sizes.
- Prepare GitHub Actions testing and trusted npm releases with provenance; improve metadata and documentation.

### 0.3.7 (2026-12-20)
- Separate Android client repository, updated project metadata and icon.
- First public npm release.

Earlier development history is retained in the [German archive](docs/README.de.md).

## License

MIT License. See [LICENSE](LICENSE).

Copyright (c) 2026-2027 Tablet Manager contributors <helfi9999@gmail.com>
