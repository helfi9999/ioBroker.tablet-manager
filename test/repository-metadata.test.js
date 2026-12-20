'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const pkg = require('../package.json');
const io = require('../io-package.json');
const admin = require('../admin/jsonConfig.json');
const languages = ['de', 'en', 'ru', 'pt', 'nl', 'fr', 'it', 'es', 'pl', 'uk', 'zh-cn'];

test('release metadata: versions, current news and translations are consistent', () => {
    assert.equal(pkg.version, io.common.version);
    for (const language of languages) assert.ok(io.common.news[pkg.version][language]);
    assert.equal(pkg.engines.node, '>=22');
});

test('Admin i18n: all configured text keys exist in every language', () => {
    assert.equal(admin.i18n, true);
    const english = require('../admin/i18n/en.json');
    function walk(node) {
        if (!node || typeof node !== 'object') return;
        for (const [field, value] of Object.entries(node)) {
            if (['label', 'title', 'text'].includes(field) && typeof value === 'string') {
                assert.ok(Object.hasOwn(english, value), `Missing i18n key: ${value}`);
            } else walk(value);
        }
    }
    walk(admin);
    for (const language of languages) {
        const dictionary = require(`../admin/i18n/${language}.json`);
        assert.deepEqual(Object.keys(dictionary).sort(), Object.keys(english).sort());
        for (const key of Object.keys(english)) {
            assert.equal(typeof dictionary[key], 'string');
            assert.ok(dictionary[key].trim());
            if (language !== 'en' && key.split(/\s+/).length > 5) assert.notEqual(dictionary[key], english[key]);
        }
    }
});

test('Admin responsive layout: all panel controls have valid breakpoint widths', () => {
    for (const panel of Object.values(admin.items)) {
        for (const field of Object.values(panel.items)) {
            for (const size of ['xs', 'sm', 'md', 'lg', 'xl']) {
                assert.ok(Number.isInteger(field[size]) && field[size] >= 1 && field[size] <= 12, `${field.type}: invalid ${size}`);
            }
        }
    }
});
