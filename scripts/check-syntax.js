'use strict';
const { readdirSync } = require('node:fs');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');
function check(path) {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
        const name = join(path, entry.name);
        if (entry.isDirectory()) check(name);
        else if (name.endsWith('.js')) execFileSync(process.execPath, ['--check', name], { stdio: 'inherit' });
    }
}
execFileSync(process.execPath, ['--check', 'main.js'], { stdio: 'inherit' });
for (const path of ['lib', 'test', 'scripts']) check(path);
