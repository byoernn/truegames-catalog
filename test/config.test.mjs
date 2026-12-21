import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHARTER, clampConfig, evaluateConfig } from '../tools/lib/config.mjs';
import { getValidators, ROOT } from '../tools/lib/catalog.mjs';
import { VECTORS } from './helpers.mjs';

const manifest = JSON.parse(readFileSync(join(VECTORS, 'manifest.json'), 'utf8'));

for (const c of manifest.cases.filter((x) => x.file.startsWith('config-'))) {
  test(`Vektor ${c.file} → ${c.expect}`, () => {
    const bytes = readFileSync(join(VECTORS, c.file));
    const signature = c.sig ? readFileSync(join(VECTORS, c.sig), 'utf8') : undefined;
    const r = evaluateConfig({ bytes, signature, publicKeys: manifest.publicKeys.config, storedVersion: c.storedVersion });
    assert.equal(r.reason, c.expect);
    if (c.expect === 'OK') assert.equal(r.stricterThanCharter, c.stricterThanCharter);
  });
}

test('lockerere Remote-Werte werden auf die Charta geklemmt', () => {
  const looser = JSON.parse(readFileSync(join(VECTORS, 'config-looser.json'), 'utf8'));
  const { effective } = clampConfig(looser);
  assert.deepEqual(effective.ads, CHARTER.ads);
});

test('strengere Remote-Werte gelten', () => {
  const { effective, stricterThanCharter } = clampConfig({ configVersion: 2, ads: { interstitial: { maxPerDay: 1, cooldownMinutes: 60 }, banner: { detail: false } } });
  assert.equal(effective.ads.interstitial.maxPerDay, 1);
  assert.equal(effective.ads.interstitial.cooldownMinutes, 60);
  assert.equal(effective.ads.banner.detail, false);
  assert.equal(effective.ads.banner.discover, true);
  assert.equal(stricterThanCharter, true);
});

test('fehlende oder unsinnige Felder ⇒ Charta-Werte', () => {
  const { effective } = clampConfig({ configVersion: 1, ads: { enabled: 'ja', interstitial: { maxPerDay: -5, graceHours: 1.5 } } });
  assert.deepEqual(effective.ads, CHARTER.ads);
});

test('Remote kann Werbung nicht einschalten, wenn die App sie nicht vorsieht', () => {
  const noAds = structuredClone(CHARTER);
  noAds.ads.enabled = false;
  assert.equal(clampConfig({ ads: { enabled: true } }, noAds).effective.ads.enabled, false);
});

test('Repo-Config ist schemagültig und werbefrei (Modus A)', () => {
  const cfg = JSON.parse(readFileSync(join(ROOT, 'config/config.v1.json'), 'utf8'));
  assert.equal(getValidators().config(cfg), true, JSON.stringify(getValidators().config.errors));
  const { effective } = clampConfig(cfg);
  assert.equal(effective.ads.enabled, false);
  assert.equal(effective.ads.rewarded.enabled, false);
});
