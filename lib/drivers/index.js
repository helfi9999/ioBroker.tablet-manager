'use strict';
const { FullyDriver } = require('./fully');
const { ClientDriver } = require('./client');
const factories = { fully: (device, options) => new FullyDriver(device, options), client: (device, options) => new ClientDriver(device, options) };
function createDriver(device, options) {
    const factory = Object.hasOwn(factories, device.driver) ? factories[device.driver] : undefined;
    if (!factory) throw new Error('Unsupported device driver');
    return factory(device, options);
}
module.exports = { createDriver };
