#!/usr/bin/env node
// Validates the catalog source and builds the deployable site in dist/.
//
//   node tools/build.mjs --check            validate only (PRs)
//   node tools/build.mjs                     validate, assemble, sign, write dist/
//   node tools/build.mjs --fallback          catalogVersion 0 for the APK bundle (Kap. 7.4)
//
// Options: --strict (warnings fail), --src DIR, --out DIR, --version N, --unsigned
// Keys (never committed): env CATALOG_SIGNING_KEY, CONFIG_SIGNING_KEY
//   (base64 32-byte seed or PKCS#8 PEM; generate with tools/keygen.mjs)
import { mkdirSync, writeFileSync, copyFileSync, readFileSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { loadSource, validateSource, assembleCatalog, serialize, getValidators, formatAjvErrors, LIMITS, ROOT } from './lib/catalog.mjs';
import { privateKeyFrom, signBytes, rawPublicKeyOf } from './lib/ed25519.mjs';

const { values: opt } = parseArgs({
  options: {
    check: { type: 'boolean', default: false },
    strict: { type: 'boolean', default: false },
    fallback: { type: 'boolean', default: false },
    unsigned: { type: 'boolean', default: false },
    src: { type: 'string', default: ROOT },
    out: { type: 'string', default: join(ROOT, 'dist') },
    version: { type: 'string' },
    now: { type: 'string' },
  },
});

const srcDir = resolve(opt.src);
const now = opt.now ? new Date(opt.now) : new Date();
const log = (...a) => console.log(...a);
const fail = (msg) => { console.error(`✗ ${msg}`); process.exit(1); };

// 1. Load + validate
const source = loadSource(srcDir);
const { errors, warnings } = validateSource(source, { srcDir, now });
errors.unshift(...source.errors);

const configPath = join(srcDir, 'config/config.v1.json');
let configBytes = null;
if (existsSync(configPath)) {
  configBytes = readFileSync(configPath);
  const cfg = JSON.parse(configBytes.toString('utf8'));
  const vc = getValidators().config;
  if (!vc(cfg)) errors.push(...formatAjvErrors(vc.errors, 'config/config.v1.json '));
} else {
  warnings.push('config/config.v1.json fehlt – die App nutzt ihre eingebauten Werte.');
}

for (const w of warnings) log(`⚠ ${w}`);
for (const e of errors) console.error(`✗ ${e}`);
if (errors.length) fail(`${errors.length} Fehler – Build abgebrochen.`);
if (opt.strict && warnings.length) fail(`${warnings.length} Warnung(en) im --strict-Modus.`);

// 2. Assemble
const catalogVersion = opt.fallback ? 0
  : (opt.version ?? process.env.CATALOG_VERSION) ? Number(opt.version ?? process.env.CATALOG_VERSION)
  : Math.floor(now.getTime() / 60000); // minutes since epoch: monotonic across CI runs
if (!Number.isSafeInteger(catalogVersion) || catalogVersion < 0) fail(`Ungültige catalogVersion: ${catalogVersion}`);

const catalog = assembleCatalog(source, { catalogVersion, now });
const vcat = getValidators().catalog;
if (!vcat(catalog)) fail(`Zusammengesetzter Katalog ist ungültig:\n${formatAjvErrors(vcat.errors).join('\n')}`);
const bytes = serialize(catalog);
if (bytes.length > LIMITS.catalogMaxBytes) fail(`catalog.v1.json ist ${bytes.length} Byte groß (max. ${LIMITS.catalogMaxBytes}).`);

const active = catalog.entries.filter((e) => e.status === 'active').length;
log(`✓ ${catalog.entries.length} Einträge (${active} aktiv), ${catalog.categories.length} Kategorien, ${bytes.length} Byte`);
if (opt.check) process.exit(0);

// 3. Sign
const sigs = {};
for (const [name, envName, data] of [['catalog', 'CATALOG_SIGNING_KEY', bytes], ['config', 'CONFIG_SIGNING_KEY', configBytes]]) {
  if (!data) continue;
  const material = process.env[envName];
  if (!material) {
    if (opt.unsigned || opt.fallback) { log(`⚠ ${envName} nicht gesetzt – ${name} bleibt unsigniert.`); continue; }
    // Without a config key the config is simply not published: the app keeps its
    // built-in defaults (Modus A has nothing remote to steer).
    if (name === 'config') { log(`⚠ ${envName} nicht gesetzt – config.v1.json wird nicht veröffentlicht, die App nutzt ihre Standardwerte.`); continue; }
    fail(`${envName} nicht gesetzt. Für lokale Tests --unsigned verwenden.`);
  }
  const key = privateKeyFrom(material);
  sigs[name] = signBytes(data, key);
  log(`✓ ${name} signiert (Public Key ${rawPublicKeyOf(key)})`);
}

// 4. Write dist/
const out = resolve(opt.out);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'catalog.v1.json'), bytes);
if (sigs.catalog) writeFileSync(join(out, 'catalog.v1.json.sig'), `${sigs.catalog}\n`);
if (configBytes && (sigs.config || opt.unsigned)) writeFileSync(join(out, 'config.v1.json'), configBytes);
if (sigs.config) writeFileSync(join(out, 'config.v1.json.sig'), `${sigs.config}\n`);

const assets = new Set(catalog.entries.flatMap((e) => [e.icon, e.cover, ...e.screenshots]));
for (const rel of assets) {
  mkdirSync(dirname(join(out, rel)), { recursive: true });
  copyFileSync(join(srcDir, rel), join(out, rel));
}
for (const dir of ['schema', 'keys']) {
  const from = join(ROOT, dir); // schema and public keys belong to the repo, not to the source
  if (!existsSync(from)) continue;
  mkdirSync(join(out, dir), { recursive: true });
  for (const f of readdirSync(from)) copyFileSync(join(from, f), join(out, dir, f));
}
writeFileSync(join(out, '.nojekyll'), '');
// Cloudflare Pages honours _headers (GitHub Pages ignores it): short cache for the
// signed files so updates and the seal removal (Kap. 9) reach the app quickly.
writeFileSync(join(out, '_headers'), ['/catalog.v1.json*', '/config.v1.json*'].map((p) => `${p}\n  Cache-Control: public, max-age=300\n  X-Content-Type-Options: nosniff`).join('\n') + '\n/assets/*\n  Cache-Control: public, max-age=86400\n');
if (process.env.CATALOG_DOMAIN) writeFileSync(join(out, 'CNAME'), `${process.env.CATALOG_DOMAIN}\n`);
writeFileSync(join(out, 'index.html'), indexHtml(catalog));
log(`✓ dist geschrieben: ${out} (catalogVersion ${catalogVersion}, gültig bis ${catalog.expiresAt})`);

function keyLinks() {
  const dir = join(ROOT, 'keys');
  if (!existsSync(dir)) return '';
  return readdirSync(dir).filter((f) => f.endsWith('.pub')).map((f) => ` · <a href="keys/${f}">${f}</a>`).join('');
}

function indexHtml(c) {
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const rows = c.entries.map((e) => `<tr><td><img src="${esc(e.icon)}" alt="" width="40" height="40"></td><td>${esc(e.title.de)}</td><td>${esc(e.type)}</td><td>${esc(e.status)}</td><td>${esc(e.iapCheckedAt)}</td><td>${e.web ? `<a href="${esc(e.web.url)}" rel="noopener">${esc(new URL(e.web.url).host)}</a>` : esc(e.android.packageName)}</td></tr>`).join('\n');
  return `<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>TrueGames-Katalog</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:860px;margin:2rem auto;padding:0 1rem;color:#1a1a1a}table{border-collapse:collapse;width:100%}td,th{padding:.4rem .5rem;border-bottom:1px solid #ddd;text-align:left}img{border-radius:8px}code{background:#f2f2f2;padding:0 .25rem}</style></head>
<body><h1>TrueGames-Katalog</h1>
<p>Kuratierte Spiele ohne Käufe, ohne Werbung und ohne Demo-Version. Diese Seite ist die öffentliche, signierte Quelle der TrueGames-App.</p>
<p>Version <code>${c.catalogVersion}</code> · erzeugt ${esc(c.generatedAt)} · gültig bis ${esc(c.expiresAt)} · <a href="catalog.v1.json">catalog.v1.json</a> · <a href="catalog.v1.json.sig">Signatur</a>${keyLinks()} · <a href="schema/catalog.v1.schema.json">Schema</a></p>
<table><thead><tr><th></th><th>Spiel</th><th>Typ</th><th>Status</th><th>Geprüft</th><th>Quelle</th></tr></thead><tbody>
${rows}
</tbody></table></body></html>
`;
}
