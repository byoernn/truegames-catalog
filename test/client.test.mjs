// Reference tests for the client acceptance rules (DoD M1). The Android client must
// pass the same cases using test/vectors/manifest.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { evaluateCatalog, localized, sealVisible } from '../tools/lib/client.mjs';
import { VECTORS } from './helpers.mjs';

const manifest = JSON.parse(readFileSync(join(VECTORS, 'manifest.json'), 'utf8'));
const now = new Date(manifest.now);
const keys = manifest.publicKeys.catalog;

for (const c of manifest.cases.filter((x) => x.file.startsWith('catalog-') && x.sig)) {
  test(`Vektor ${c.file} → ${c.expect}${c.expired ? ' (abgelaufen)' : ''}`, () => {
    const bytes = readFileSync(join(VECTORS, c.file));
    const signature = readFileSync(join(VECTORS, c.sig), 'utf8');
    const r = evaluateCatalog({ bytes, signature, publicKeys: keys, storedVersion: c.storedVersion, now });
    assert.equal(r.reason, c.expect);
    assert.equal(r.accepted, c.expect === 'OK');
    if (c.expect === 'OK') assert.equal(Boolean(r.expired), Boolean(c.expired));
  });
}

test('Reserve-Schlüssel wird akzeptiert (Rotation)', () => {
  const bytes = readFileSync(join(VECTORS, 'catalog-reserve-key.json'));
  const signature = readFileSync(join(VECTORS, 'catalog-reserve-key.json.sig'), 'utf8');
  assert.equal(evaluateCatalog({ bytes, signature, publicKeys: keys, storedVersion: 0, now }).keyIndex, 1);
  assert.equal(evaluateCatalog({ bytes, signature, publicKeys: [keys[0]], storedVersion: 0, now }).reason, 'BAD_SIGNATURE');
});

test('Signatur mit Leerzeichen/Zeilenumbruch und kaputte Signatur', () => {
  const bytes = readFileSync(join(VECTORS, 'catalog-valid.json'));
  const sig = readFileSync(join(VECTORS, 'catalog-valid.json.sig'), 'utf8');
  assert.equal(evaluateCatalog({ bytes, signature: `  ${sig}\n`, publicKeys: keys, storedVersion: 0, now }).accepted, true);
  assert.equal(evaluateCatalog({ bytes, signature: 'AAAA', publicKeys: keys, storedVersion: 0, now }).reason, 'BAD_SIGNATURE');
});

test('Gebündelter Fallback hat catalogVersion 0, jeder echte Katalog ist neuer', () => {
  const fb = JSON.parse(readFileSync(join(VECTORS, 'catalog-fallback.json'), 'utf8'));
  assert.equal(fb.catalogVersion, 0);
});

test('Fallback DE, wenn EN fehlt', () => {
  assert.equal(localized({ de: 'Nur Deutsch' }, 'en'), 'Nur Deutsch');
  assert.equal(localized({ de: 'Hallo', en: 'Hello' }, 'en'), 'Hello');
});

test('Siegel nach 90 Tagen ausgeblendet', () => {
  assert.equal(sealVisible({ iapCheckedAt: '2026-09-22' }, now), true); // 90 Tage
  assert.equal(sealVisible({ iapCheckedAt: '2026-09-21' }, now), false); // 91 Tage
  assert.equal(sealVisible({ iapCheckedAt: 'kaputt' }, now), false);
});
