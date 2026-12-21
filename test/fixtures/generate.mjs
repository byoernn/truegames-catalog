#!/usr/bin/env node
// Generates the fixture catalog (spec Appendix E) and signed test vectors for the
// Android client tests. Deterministic: fixed date and a fixed TEST key (Ed25519
// signatures are deterministic), so re-running produces identical files.
//
//   node test/fixtures/generate.mjs
//
// The TEST key below is public on purpose. It must never be embedded in a release build.
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { loadSource, validateSource, assembleCatalog, serialize } from '../../tools/lib/catalog.mjs';
import { privateKeyFrom, rawPublicKeyOf, signBytes } from '../../tools/lib/ed25519.mjs';

const HERE = new URL('.', import.meta.url).pathname;
const SRC = join(HERE, 'src');
const OUT = join(HERE, '..', 'vectors');
export const FIXTURE_NOW = new Date('2026-12-21T10:00:00Z');

const seed = (label) => createHash('sha256').update(label).digest().toString('base64');
export const TEST_KEYS = {
  catalogActive: seed('truegames-TEST-ONLY-catalog-1'),
  catalogReserve: seed('truegames-TEST-ONLY-catalog-2'),
  config: seed('truegames-TEST-ONLY-config-1'),
  attacker: seed('truegames-TEST-ONLY-attacker'),
};

const loc = (de, en) => (en === undefined ? { de } : { de, en });
function entry(id, over = {}) {
  const base = {
    id,
    status: 'active',
    type: 'pwa',
    title: loc(`Fixture ${id}`, `Fixture ${id}`),
    description: loc('Testeintrag für den Fixture-Katalog.', 'Test entry for the fixture catalog.'),
    tags: { de: ['Test'], en: ['Test'] },
    categories: ['arcade'],
    developer: { name: 'TrueGames Test', url: 'https://example.org/' },
    isOwnTitle: true,
    icon: `assets/${id}/icon-512.webp`,
    cover: `assets/${id}/cover.webp`,
    screenshots: [`assets/${id}/1.webp`],
    ageRating: { usk: 0 },
    durationMin: 5,
    orientation: 'portrait',
    offline: true,
    inGameAds: false,
    iapCheckedAt: '2026-12-01',
    iapCheckedVersion: '1.0.0',
    license: null,
    permissionRef: null,
    sourceUrl: null,
    hostedBy: 'self',
    featured: false,
    addedAt: '2026-10-01',
    web: { url: `https://${id}.example.org/`, allowedHosts: [`${id}.example.org`], storageProfile: `entry-${id}` },
    android: null,
    saveInfo: loc('Spielstand nur auf diesem Gerät.', 'Progress is stored on this device only.'),
    hasDemoOrLite: false,
    truegamesProgress: false,
  };
  return { ...base, ...over };
}

const entries = [
  entry('fx-featured', { featured: true, addedAt: '2026-12-15', truegamesProgress: true, title: loc('Spiel der Woche', 'Game of the week') }),
  entry('fx-coming-soon', { status: 'coming_soon', addedAt: '2026-12-20' }),
  entry('fx-under-review', { status: 'under_review' }),
  entry('fx-removed', { status: 'removed' }),
  entry('fx-blocked'), // blocked via config fixture blockedEntryIds
  entry('fx-seal-expired', { iapCheckedAt: '2026-08-01', categories: ['denken'] }),
  entry('fx-android', {
    type: 'android', web: null, isOwnTitle: false, license: 'MIT', hostedBy: 'developer',
    sourceUrl: 'https://example.org/source',
    android: { packageName: 'org.example.truegames.fixture', playUrl: 'https://play.google.com/store/apps/details?id=org.example.truegames.fixture' },
  }),
  entry('fx-online-only', { offline: false, durationMin: 20, categories: ['denken'] }),
  entry('fx-landscape', { orientation: 'landscape', screenshots: ['assets/fx-landscape/1.webp'], ageRating: { usk: 12 } }),
  entry('fx-no-en', {
    title: loc('Nur Deutsch'), description: loc('Dieser Eintrag hat keine englischen Texte.'),
    tags: { de: ['Test'] }, saveInfo: loc('Spielstand nur auf diesem Gerät.'), durationMin: 4,
  }),
];

const meta = {
  minAppVersionCode: 1,
  categories: [
    { id: 'arcade', title: loc('Arcade', 'Arcade') },
    { id: 'denken', title: loc('Denken & Puzzle', 'Puzzle') },
    { id: 'leer', title: loc('Leere Kategorie', 'Empty category') },
  ],
};

const configBase = {
  configVersion: 5,
  ads: {
    enabled: true,
    banner: { discover: true, detail: true },
    interstitial: { enabled: true, minActiveMinutes: 8, cooldownMinutes: 15, maxPerHour: 2, maxPerDay: 4, graceHours: 48, graceRounds: 3, afterRewardedMinutes: 30, allowVideo: true },
    rewarded: { enabled: true, maxPerDay: 4, adFreeHours: 3 },
  },
  blockedEntryIds: ['fx-blocked'],
  disableWebAddForHosts: ['blocked-host.example.org'],
};
const configLooser = structuredClone(configBase);
configLooser.configVersion = 6;
Object.assign(configLooser.ads.interstitial, { minActiveMinutes: 2, cooldownMinutes: 5, maxPerHour: 10, maxPerDay: 20, graceHours: 0, graceRounds: 0, afterRewardedMinutes: 0 });
Object.assign(configLooser.ads.rewarded, { maxPerDay: 50, adFreeHours: 1 });
const configStricter = structuredClone(configBase);
configStricter.configVersion = 7;
Object.assign(configStricter.ads.interstitial, { maxPerDay: 2, cooldownMinutes: 30, allowVideo: false });
configStricter.ads.banner.detail = false;

const json = (o) => `${JSON.stringify(o, null, 2)}\n`;

export function generate() {
  // 1. Source tree
  rmSync(join(SRC, 'entries'), { recursive: true, force: true });
  mkdirSync(join(SRC, 'entries'), { recursive: true });
  writeFileSync(join(SRC, 'catalog.meta.json'), json(meta));
  for (const e of entries) writeFileSync(join(SRC, 'entries', `${e.id}.json`), json(e));
  mkdirSync(join(SRC, 'config'), { recursive: true });
  writeFileSync(join(SRC, 'config', 'config.v1.json'), json(configBase));

  const source = loadSource(SRC);
  const { errors } = validateSource(source, { srcDir: SRC, now: FIXTURE_NOW });
  if (errors.length) throw new Error(`Fixture ungültig:\n${errors.join('\n')}`);

  // 2. Vectors
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const kActive = privateKeyFrom(TEST_KEYS.catalogActive);
  const kReserve = privateKeyFrom(TEST_KEYS.catalogReserve);
  const kConfig = privateKeyFrom(TEST_KEYS.config);
  const kAttacker = privateKeyFrom(TEST_KEYS.attacker);

  const manifest = { note: 'TEST-ONLY keys. Never embed in a release build.', now: FIXTURE_NOW.toISOString(), publicKeys: {
    catalog: [rawPublicKeyOf(kActive), rawPublicKeyOf(kReserve)], config: [rawPublicKeyOf(kConfig)],
  }, cases: [] };
  const write = (name, bytes, key, expect, extra = {}) => {
    writeFileSync(join(OUT, name), bytes);
    if (key) writeFileSync(join(OUT, `${name}.sig`), `${signBytes(bytes, key)}\n`);
    manifest.cases.push({ file: name, sig: key ? `${name}.sig` : null, ...extra, expect });
  };

  const catalog = (v, mutate) => { const c = assembleCatalog(source, { catalogVersion: v, now: FIXTURE_NOW }); mutate?.(c); return serialize(c); };

  const valid = catalog(100);
  write('catalog-valid.json', valid, kActive, 'OK', { storedVersion: 0 });
  write('catalog-reserve-key.json', catalog(101), kReserve, 'OK', { storedVersion: 100 });
  const tampered = Buffer.from(valid);
  const pos = tampered.indexOf('"durationMin": 5') + 15; // 5 -> 6, still valid JSON
  tampered[pos] = '6'.charCodeAt(0);
  writeFileSync(join(OUT, 'catalog-tampered.json'), tampered);
  writeFileSync(join(OUT, 'catalog-tampered.json.sig'), `${signBytes(valid, kActive)}\n`);
  manifest.cases.push({ file: 'catalog-tampered.json', sig: 'catalog-tampered.json.sig', storedVersion: 0, expect: 'BAD_SIGNATURE' });
  write('catalog-lower-version.json', catalog(99), kActive, 'LOWER_VERSION', { storedVersion: 100 });
  write('catalog-same-version.json', catalog(100), kActive, 'SAME_VERSION', { storedVersion: 100 });
  write('catalog-unknown-major.json', catalog(102, (c) => { c.schemaVersion = 2; }), kActive, 'UNKNOWN_MAJOR', { storedVersion: 100 });
  write('catalog-foreign-key.json', catalog(103), kAttacker, 'BAD_SIGNATURE', { storedVersion: 100 });
  write('catalog-expired.json', catalog(104, (c) => { c.expiresAt = '2026-12-01T00:00:00Z'; }), kActive, 'OK', { storedVersion: 100, expired: true });
  write('catalog-fallback.json', catalog(0), null, 'BUNDLED', { note: 'Gebündelter Fallback (catalogVersion 0), wird nicht über das Netz akzeptiert.' });

  write('config-base.json', Buffer.from(json(configBase)), kConfig, 'OK', { storedVersion: 0, stricterThanCharter: false });
  write('config-looser.json', Buffer.from(json(configLooser)), kConfig, 'OK', { storedVersion: 5, stricterThanCharter: false, note: 'Lockerer als die Charta: wird auf Charta-Werte geklemmt.' });
  write('config-stricter.json', Buffer.from(json(configStricter)), kConfig, 'OK', { storedVersion: 6, stricterThanCharter: true });
  write('config-unsigned.json', Buffer.from(json({ ...configBase, configVersion: 8 })), null, 'BAD_SIGNATURE', { storedVersion: 7 });
  write('config-lower-version.json', Buffer.from(json({ ...configBase, configVersion: 4 })), kConfig, 'LOWER_VERSION', { storedVersion: 5 });

  writeFileSync(join(OUT, 'manifest.json'), json(manifest));
  return manifest;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const m = generate();
  console.log(`✓ ${m.cases.length} Testvektoren in test/vectors/`);
}
