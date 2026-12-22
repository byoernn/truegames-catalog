import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkProgress, LIMITS } from '../tools/lib/progress.mjs';
import { ROOT } from '../tools/lib/catalog.mjs';

const NOW = new Date('2026-12-22T15:00:00Z');
const base = () => ({
  v: 1,
  updatedAt: '2026-12-22T14:05:00Z',
  xp: 10,
  level: 2,
  achievements: [
    { id: 'erster_sieg', title: { de: 'Erster Sieg', en: 'First win' }, unlockedAt: '2026-12-20T18:30:00Z' },
    { id: 'zweiter', title: { de: 'Zweiter' }, unlockedAt: null },
  ],
  stats: { bestWave: { label: { de: 'Beste Welle' }, value: 17 } },
});
const run = (o, now = NOW) => checkProgress(typeof o === 'string' ? o : JSON.stringify(o), { now });

test('Beispiel aus docs/progress.md ist gültig', () => {
  const md = readFileSync(join(ROOT, 'docs/progress.md'), 'utf8');
  const json = md.match(/```json\n([\s\S]*?)```/)[1];
  const r = run(json);
  assert.deepEqual(r.errors, []);
  assert.equal(r.summary.unlocked, 1);
  assert.equal(r.summary.achievements, 2);
});

test('gültige Datei mit Zusammenfassung', () => {
  const r = run(base());
  assert.equal(r.ok, true);
  assert.deepEqual(r.summary, { achievements: 2, unlocked: 1, stats: 1, bytes: JSON.stringify(base()).length });
});

test('nur v ist Pflicht, fehlendes updatedAt warnt', () => {
  const r = run({ v: 1 });
  assert.equal(r.ok, true);
  assert.ok(r.warnings.some((w) => w.includes('updatedAt')));
});

const bad = [
  ['leer', '', /leer/],
  ['kein JSON', '{v:1}', /JSON/],
  ['Liste statt Objekt', '[]', /Objekt/],
  ['v fehlt', {}, /"v"/],
  ['v als Text', { v: '1' }, /"v"/],
  ['v = 2', { v: 2 }, /"v"/],
  ['id mit Großbuchstaben', (o) => { o.achievements[0].id = 'ErsterSieg'; }, /id/],
  ['doppelte id', (o) => { o.achievements[1].id = 'erster_sieg'; }, /doppelt/],
  ['title ohne de', (o) => { o.achievements[0].title = { en: 'x' }; }, /\.de/],
  ['title zu lang', (o) => { o.achievements[0].title.de = 'x'.repeat(61); }, /60/],
  ['en zu lang', (o) => { o.achievements[0].title.en = 'x'.repeat(61); }, /60/],
  ['Zeitpunkt ohne Z', (o) => { o.achievements[0].unlockedAt = '2026-12-20T18:30:00'; }, /UTC/],
  ['Zeitpunkt in der Zukunft', (o) => { o.achievements[0].unlockedAt = '2026-12-22T15:06:00Z'; }, /Zukunft/],
  ['achievements kein Array', (o) => { o.achievements = {}; }, /Liste/],
  ['zu viele Erfolge', (o) => { o.achievements = Array.from({ length: 201 }, (_, i) => ({ id: `a${i}`, title: { de: 'x' } })); }, /200/],
  ['stats-Wert keine ganze Zahl', (o) => { o.stats.bestWave.value = 1.5; }, /ganze Zahl/],
  ['stats-Schlüssel ungültig', (o) => { o.stats['best-wave'] = o.stats.bestWave; }, /Schlüssel/],
  ['zu viele stats', (o) => { for (let i = 0; i < 10; i++) o.stats[`s${i}`] = { label: { de: 'x' }, value: i }; }, /10/],
  ['levelTitle null', (o) => { o.levelTitle = null; }, /levelTitle/],
  ['updatedAt ungültig', (o) => { o.updatedAt = 'gestern'; }, /updatedAt/],
];
for (const [name, change, re] of bad) {
  test(`Fehler: ${name}`, () => {
    let input = change;
    if (typeof change === 'function') { input = base(); change(input); }
    const r = run(input);
    assert.equal(r.ok, false);
    assert.ok(r.errors.some((e) => re.test(e)), r.errors.join('\n'));
  });
}

test('5 Minuten Toleranz für die Uhr', () => {
  const o = base();
  o.achievements[0].unlockedAt = '2026-12-22T15:04:59Z';
  assert.equal(run(o).ok, true);
});

test('zu große Datei', () => {
  const r = run(JSON.stringify({ v: 1, pad: 'x'.repeat(LIMITS.maxBytes) }));
  assert.equal(r.ok, false);
  assert.match(r.errors[0], /Byte/);
});

test('ungültige xp und level nur Warnung', () => {
  const o = base();
  o.xp = -1;
  o.level = 'drei';
  const r = run(o);
  assert.equal(r.ok, true);
  assert.equal(r.warnings.filter((w) => /xp|level/.test(w)).length, 2);
});

test('unbekannte Felder sind erlaubt', () => {
  const o = base();
  o.zukunft = { a: 1 };
  assert.equal(run(o).ok, true);
});
