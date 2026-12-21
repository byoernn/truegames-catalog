import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadSource, validateSource, ROOT } from '../tools/lib/catalog.mjs';
import { FIXTURE_SRC, NOW, tempSource, editEntry } from './helpers.mjs';

const run = (dir, now = NOW) => validateSource(loadSource(dir), { srcDir: dir, now });

test('echter Katalog im Repo ist gültig', () => {
  const { errors } = run(ROOT, new Date());
  assert.deepEqual(errors, []);
});

test('Fixture-Katalog (Anhang E) ist gültig und liefert die erwarteten Warnungen', () => {
  const { errors, warnings } = run(FIXTURE_SRC);
  assert.deepEqual(errors, []);
  assert.ok(warnings.some((w) => w.includes('fx-seal-expired') && w.includes('Siegel')));
  assert.ok(warnings.some((w) => w.includes('fx-no-en') && w.includes('englische')));
  assert.ok(warnings.some((w) => w.includes('„leer“')));
});

const cases = [
  ['unbekanntes Feld', (e) => { e.price = 0; }, /price/],
  ['Demo/Lite-Version', (e) => { e.hasDemoOrLite = true; }, /hasDemoOrLite|constant/],
  ['USK 16 nicht erlaubt', (e) => { e.ageRating.usk = 16; }, /usk/],
  ['http statt https', (e) => { e.web.url = 'http://fx-featured.example.org/'; }, /url/],
  ['Host fehlt in allowedHosts', (e) => { e.web.url = 'https://other.example.org/'; }, /allowedHosts/],
  ['falsches storageProfile', (e) => { e.web.storageProfile = 'entry-anders'; }, /storageProfile/],
  ['Android mit web-Block', (e) => { e.type = 'android'; e.android = { packageName: 'a.b', playUrl: 'https://play.google.com/store/apps/details?id=a.b' }; }, /web|truegamesProgress/],
  ['Fremdtitel ohne Lizenz', (e) => { e.isOwnTitle = false; }, /license|permissionRef|anyOf/],
  ['unbekannte Kategorie', (e) => { e.categories = ['gibtsnicht']; }, /Kategorie/],
  ['addedAt in der Zukunft', (e) => { e.addedAt = '2027-06-01'; }, /Zukunft/],
  ['fehlendes Bild', (e) => { e.screenshots = ['assets/fx-featured/fehlt.webp']; }, /fehlt/],
  ['Bild aus fremdem Ordner', (e) => { e.icon = 'assets/fx-removed/icon-512.webp'; }, /assets\/fx-featured/],
  ['fehlende saveInfo', (e) => { delete e.saveInfo; }, /saveInfo/],
  ['status unbekannt', (e) => { e.status = 'beta'; }, /status|allowed/],
];
for (const [name, mutate, pattern] of cases) {
  test(`Fehler: ${name}`, () => {
    const dir = tempSource((d) => editEntry(d, 'fx-featured', mutate));
    const { errors } = run(dir);
    assert.ok(errors.length > 0, 'Fehler erwartet');
    assert.match(errors.join('\n'), pattern);
  });
}

test('Fehler: zwei featured-Einträge', () => {
  const dir = tempSource((d) => editEntry(d, 'fx-landscape', (e) => { e.featured = true; }));
  assert.match(run(dir).errors.join('\n'), /Genau ein featured/);
});

test('Fehler: featured bei coming_soon', () => {
  const dir = tempSource((d) => editEntry(d, 'fx-coming-soon', (e) => { e.featured = true; }));
  assert.match(run(dir).errors.join('\n'), /featured ist nur für status=active/);
});

test('Fehler: Dateiname ≠ id', () => {
  const dir = tempSource((d) => editEntry(d, 'fx-removed', (e) => { e.id = 'fx-anders'; e.web.storageProfile = 'entry-fx-anders'; }));
  assert.match(run(dir).errors.join('\n'), /Dateiname/);
});

test('Fehler: Icon in falscher Größe (Cover als Icon)', () => {
  const dir = tempSource((d) => copyFileSync(join(d, 'assets/fx-featured/cover.webp'), join(d, 'assets/fx-featured/icon-512.webp')));
  assert.match(run(dir).errors.join('\n'), /icon muss 512×512/);
});

test('Fehler: Datei ist kein WebP', () => {
  const dir = tempSource((d) => writeFileSync(join(d, 'assets/fx-featured/1.webp'), 'kein Bild'));
  assert.match(run(dir).errors.join('\n'), /kein gültiges WebP/);
});

test('Fehler: permissionRef zeigt ins Leere', () => {
  const dir = tempSource((d) => editEntry(d, 'fx-android', (e) => { e.license = null; e.permissionRef = 'docs/permissions/fehlt.md'; }));
  assert.match(run(dir).errors.join('\n'), /permissionRef/);
});

test('Warnung: Siegel älter als 90 Tage', () => {
  const { warnings } = run(FIXTURE_SRC, new Date('2027-04-01T00:00:00Z'));
  assert.ok(warnings.some((w) => w.includes('fx-featured') && w.includes('Siegel')));
});

test('kaputtes JSON wird gemeldet', () => {
  const dir = tempSource((d) => writeFileSync(join(d, 'entries/fx-removed.json'), '{ kaputt'));
  const src = loadSource(dir);
  assert.match(src.errors.join('\n'), /kein gültiges JSON/);
  rmSync(dir, { recursive: true, force: true });
});
