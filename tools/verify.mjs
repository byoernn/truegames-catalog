#!/usr/bin/env node
// Verifies a built or deployed catalog exactly like the app does.
//   node tools/verify.mjs [dist-dir-or-base-url] [--stored N]
// Public keys: keys/*.pub (base64 raw, one per file) or env CATALOG_PUBLIC_KEYS (comma separated).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { evaluateCatalog } from './lib/client.mjs';
import { evaluateConfig } from './lib/config.mjs';
import { ROOT } from './lib/catalog.mjs';

const { values: opt, positionals } = parseArgs({
  allowPositionals: true,
  options: { stored: { type: 'string', default: '0' }, 'config-stored': { type: 'string', default: '0' } },
});
const target = positionals[0] ?? join(ROOT, 'dist');

function keys(prefix) {
  const env = process.env[`${prefix.toUpperCase()}_PUBLIC_KEYS`];
  if (env) return env.split(',').map((s) => s.trim()).filter(Boolean);
  const dir = join(ROOT, 'keys');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.startsWith(`${prefix}-`) && f.endsWith('.pub')).sort()
    .map((f) => readFileSync(join(dir, f), 'utf8').trim());
}

async function load(name) {
  if (/^https:\/\//.test(target)) {
    const res = await fetch(new URL(name, target.endsWith('/') ? target : `${target}/`), { cache: 'no-store' });
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  }
  const f = join(target, name);
  return existsSync(f) ? readFileSync(f) : null;
}

let failed = false;
const catKeys = keys('catalog');
if (!catKeys.length) { console.error('✗ Keine Katalog-Public-Keys (keys/catalog-*.pub oder CATALOG_PUBLIC_KEYS).'); process.exit(1); }

const bytes = await load('catalog.v1.json');
const sig = (await load('catalog.v1.json.sig'))?.toString('utf8');
if (!bytes || !sig) { console.error('✗ catalog.v1.json oder .sig fehlt.'); process.exit(1); }
const r = evaluateCatalog({ bytes, signature: sig, publicKeys: catKeys, storedVersion: Number(opt.stored) });
if (r.accepted) console.log(`✓ Katalog gültig: Version ${r.catalog.catalogVersion}, Schlüssel #${r.keyIndex + 1}, ${r.catalog.entries.length} Einträge${r.expired ? ' – ABGELAUFEN (Werbung wäre aus)' : ''}`);
else { console.error(`✗ Katalog abgelehnt: ${r.reason}`); failed = true; }
if (r.expired) failed = true;

const cfgBytes = await load('config.v1.json');
if (cfgBytes) {
  const c = evaluateConfig({ bytes: cfgBytes, signature: (await load('config.v1.json.sig'))?.toString('utf8'), publicKeys: keys('config'), storedVersion: Number(opt['config-stored']) });
  if (c.accepted) console.log(`✓ Config gültig: Version ${c.effective.configVersion}, Werbung ${c.effective.ads.enabled ? 'an' : 'aus'}${c.stricterThanCharter ? ' (strenger als Charta)' : ''}`);
  else { console.error(`✗ Config abgelehnt: ${c.reason}`); failed = true; }
}
process.exit(failed ? 1 : 0);
