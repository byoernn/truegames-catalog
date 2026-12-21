import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateKeyPair } from '../tools/lib/ed25519.mjs';
import { generate } from './fixtures/generate.mjs';
import { FIXTURE_SRC, VECTORS, tempSource, editEntry } from './helpers.mjs';

const BUILD = new URL('../tools/build.mjs', import.meta.url).pathname;
const VERIFY = new URL('../tools/verify.mjs', import.meta.url).pathname;
const NOW = '2026-12-21T10:00:00Z';

function build(args, env = {}) {
  return spawnSync(process.execPath, [BUILD, '--src', FIXTURE_SRC, '--now', NOW, ...args], { encoding: 'utf8', env: { ...process.env, CATALOG_SIGNING_KEY: '', CONFIG_SIGNING_KEY: '', ...env } });
}

test('Build signiert, verify akzeptiert (Ende-zu-Ende)', () => {
  const cat = generateKeyPair(), cfg = generateKeyPair();
  const out = mkdtempSync(join(tmpdir(), 'tg-dist-'));
  const r = build(['--out', out, '--version', '500'], { CATALOG_SIGNING_KEY: cat.privateSeed, CONFIG_SIGNING_KEY: cfg.privateSeed });
  assert.equal(r.status, 0, r.stderr);
  for (const f of ['catalog.v1.json', 'catalog.v1.json.sig', 'config.v1.json', 'config.v1.json.sig', 'index.html', '.nojekyll', 'assets/fx-featured/icon-512.webp', 'schema/catalog.v1.schema.json']) {
    assert.ok(existsSync(join(out, f)), `${f} fehlt`);
  }
  const catalog = JSON.parse(readFileSync(join(out, 'catalog.v1.json'), 'utf8'));
  assert.equal(catalog.catalogVersion, 500);
  assert.equal(catalog.expiresAt, '2027-01-20T10:00:00Z');
  const v = spawnSync(process.execPath, [VERIFY, out, '--stored', '499'], { encoding: 'utf8', env: { ...process.env, CATALOG_PUBLIC_KEYS: cat.publicKey, CONFIG_PUBLIC_KEYS: cfg.publicKey } });
  assert.equal(v.status, 0, v.stdout + v.stderr);
  const v2 = spawnSync(process.execPath, [VERIFY, out, '--stored', '500'], { encoding: 'utf8', env: { ...process.env, CATALOG_PUBLIC_KEYS: cat.publicKey, CONFIG_PUBLIC_KEYS: cfg.publicKey } });
  assert.notEqual(v2.status, 0, 'gleiche Version darf nicht erneut akzeptiert werden');
});

test('Build ohne Schlüssel bricht ab (außer --unsigned)', () => {
  const out = mkdtempSync(join(tmpdir(), 'tg-dist-'));
  assert.notEqual(build(['--out', out]).status, 0);
  assert.equal(build(['--out', out, '--unsigned']).status, 0);
});

test('Build ist reproduzierbar (gleiche Eingaben ⇒ gleiche Bytes)', () => {
  const a = mkdtempSync(join(tmpdir(), 'tg-a-')), b = mkdtempSync(join(tmpdir(), 'tg-b-'));
  build(['--out', a, '--version', '7', '--unsigned']);
  build(['--out', b, '--version', '7', '--unsigned']);
  assert.deepEqual(readFileSync(join(a, 'catalog.v1.json')), readFileSync(join(b, 'catalog.v1.json')));
});

test('--fallback erzeugt catalogVersion 0', () => {
  const out = mkdtempSync(join(tmpdir(), 'tg-fb-'));
  assert.equal(build(['--out', out, '--fallback']).status, 0);
  assert.equal(JSON.parse(readFileSync(join(out, 'catalog.v1.json'), 'utf8')).catalogVersion, 0);
});

test('--strict lässt Warnungen fehlschlagen', () => {
  assert.notEqual(build(['--check', '--strict']).status, 0);
});

test('--check meldet Schemafehler mit Exit-Code 1', () => {
  const dir = tempSource((d) => editEntry(d, 'fx-featured', (e) => { e.hasDemoOrLite = true; }));
  const r = spawnSync(process.execPath, [BUILD, '--check', '--src', dir, '--now', NOW], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /hasDemoOrLite/);
});

test('Testvektoren sind aktuell (Generator ist deterministisch)', () => {
  const before = readFileSync(join(VECTORS, 'catalog-valid.json.sig'), 'utf8');
  const beforeManifest = readFileSync(join(VECTORS, 'manifest.json'), 'utf8');
  generate();
  assert.equal(readFileSync(join(VECTORS, 'catalog-valid.json.sig'), 'utf8'), before);
  assert.equal(readFileSync(join(VECTORS, 'manifest.json'), 'utf8'), beforeManifest);
  const diff = execFileSync('git', ['status', '--porcelain', '--', 'test/'], { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' });
  assert.ok(!/^ M/m.test(diff), `Generator ändert eingecheckte Dateien:\n${diff}`);
});
