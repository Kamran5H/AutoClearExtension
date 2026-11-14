'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

test('manifest.json is valid MV3 and all referenced assets exist on disk', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.ok(fs.existsSync(path.join(ROOT, manifest.background.service_worker)));
  assert.ok(fs.existsSync(path.join(ROOT, manifest.action.default_popup)));
  for (const [, relPath] of Object.entries(manifest.icons)) {
    assert.ok(fs.existsSync(path.join(ROOT, relPath)), `Missing icon: ${relPath}`);
  }
});

test('background.js loads in a mocked Chrome MV3 sandbox with safe defaults and Source Genius handshake', async () => {
  const src = fs.readFileSync(path.join(ROOT, 'background.js'), 'utf8');
  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    Promise,
    Set,
    Map,
    Date,
    Math,
    URL,
    chrome: {
      alarms: { create() {}, clear(_, cb) { if (cb) cb(); }, onAlarm: { addListener() {} } },
      storage: {
        local: {
          get(defaults, cb) { if (cb) cb(defaults); },
          set(_, cb) { if (cb) cb(); }
        },
        onChanged: { addListener() {} }
      },
      cookies: {
        get(q, cb) { cb(q.name === 'sg_active' ? { value: '1' } : null); },
        getAll(_, cb) { cb([]); },
        remove(_, cb) { if (cb) cb(); }
      },
      browsingData: { remove(_, __, cb) { if (cb) cb(); } },
      tabs: { query(_, cb) { cb([]); }, discard(_, cb) { if (cb) cb(); }, onActivated: { addListener() {} }, onUpdated: { addListener() {} }, onRemoved: { addListener() {} } },
      runtime: { lastError: null, onInstalled: { addListener() {} }, onStartup: { addListener() {} }, onMessage: { addListener() {} } }
    }
  };
  vm.createContext(sandbox);
  vm.runInContext(src + '\n;globalThis.__exports = { DEFAULTS, MIN_INTERVAL, isScrapeGuardActive };', sandbox);
  const exp = sandbox.__exports;
  assert.equal(exp.MIN_INTERVAL, 0.5);
  assert.equal(exp.DEFAULTS.categories.passwords, false);
  assert.equal(exp.DEFAULTS.categories.formData, false);
  assert.equal(await exp.isScrapeGuardActive(), true);
});
