'use strict';

const { configureChargers } = require('./charger');
const { configureDisplayRules } = require('./display-rules');
const { configureVisRefresh } = require('./vis-refresh');
const PROFILES = 8;
const bounded = (value, fallback, min, max) => {
    const n = Number(value);
    return value !== '' && value != null && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
};

function normalizeConfig(config) {
    const devices = [];
    const errors = [];
    const ids = new Set();
    const rows = Array.isArray(config.devices) ? config.devices : [];
    for (const [i, row] of rows.entries()) {
        if (!row || row.enabled === false) continue;
        const name = typeof row.name === 'string' ? row.name.trim() : '';
        const id = name.normalize('NFKC').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
        const invalid = (message) => errors.push('Device row ' + (i + 1) + ': ' + message);
        if (!id || id === 'info' || ids.has(id)) { invalid('unique device name required'); continue; }
        const driver = row.driver ?? 'fully';
        if (!['fully','client'].includes(driver)) { invalid('unsupported driver'); continue; }
        const host = typeof row.host === 'string' ? row.host.trim() : '';
        // Accept IPv4 or hostname; no credentials, paths, query strings, or arbitrary URLs.
        if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9.-]{0,251}[a-zA-Z0-9])?$/.test(host)) { invalid('valid IPv4 or hostname required'); continue; }
        const port = bounded(row.port, row.port == null || row.port === '' ? (driver === 'client' ? 8765 : 2323) : null, 1, 65535);
        if (port == null) { invalid('invalid port'); continue; }
        const profile = bounded(row.profile, row.profile == null || row.profile === '' ? 1 : null, 1, PROFILES);
        if (profile == null) { invalid('invalid credential profile'); continue; }
        const secret = config['credential' + profile];
        if (typeof secret !== 'string' || secret.length === 0) { invalid('credential profile is empty'); continue; }
        const auth = driver === 'client' || row.auth === 'token' ? 'token' : 'password';
        const api = row.api === 'path' || auth === 'token' ? 'path' : 'legacy';
        const protocol = row.protocol === 'https' ? 'https' : 'http';
        if (driver === 'client' && protocol !== 'http') { invalid('Client currently supports HTTP only'); continue; }
        if (driver === 'client' && !/^[A-Za-z0-9_-]{32,128}$/.test(secret)) { invalid('invalid Client API token'); continue; }
        // Bearer token as an Authorization header; enforce trusted HTTPS in production if configured.
        ids.add(id);
        devices.push({ id, name, driver, host, port, profile, secret, api, auth, protocol });
    }
    configureChargers(config.chargers, devices, errors);
    configureDisplayRules(config, devices, errors);
    configureVisRefresh(config.visRefreshRules, devices, errors);
    return {
        devices, errors,
        pollMs: 1000 * bounded(config.pollSeconds, 30, 10, 3600),
        timeoutMs: 1000 * bounded(config.timeoutSeconds, 5, 1, 30),
        cameraPollMs: 1000 * bounded(config.cameraPollSeconds, 3, 2, 10),
    };
}

module.exports = { normalizeConfig, PROFILES };
