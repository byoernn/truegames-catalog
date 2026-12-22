import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import { ROOT } from '../tools/lib/catalog.mjs';

const schema = JSON.parse(readFileSync(join(ROOT, 'schema/progress.v1.schema.json'), 'utf8'));
const validate = new Ajv2020({ strict: true, strictTypes: false, allowUnionTypes: true }).compile(schema);
const doc = readFileSync(join(ROOT, 'docs/progress.md'), 'utf8');
const example = JSON.parse(doc.match(/```json\n([\s\S]*?)```/)[1]);
const edit = (fn) => { const o = structuredClone(example); fn(o); return validate(o); };

test('Schema: Beispiel aus docs/progress.md ist gültig', () => assert.ok(validate(example), JSON.stringify(validate.errors)));
test('Schema: nur v reicht', () => assert.ok(validate({ v: 1 })));
for (const [name, fn] of [
  ['v = 2', (o) => { o.v = 2; }],
  ['id mit Großbuchstaben', (o) => { o.achievements[0].id = 'Sieg'; }],
  ['Titel länger als 60 Zeichen', (o) => { o.achievements[0].title.de = 'x'.repeat(61); }],
  ['de fehlt', (o) => { o.levelTitle = { en: 'x' }; }],
  ['levelTitle null', (o) => { o.levelTitle = null; }],
  ['Zeit ohne Z', (o) => { o.updatedAt = '2026-12-22 14:05'; }],
  ['Stat-Wert keine ganze Zahl', (o) => { Object.values(o.stats)[0].value = 1.5; }],
  ['Stat-Schlüssel mit Bindestrich', (o) => { o.stats['a-b'] = Object.values(o.stats)[0]; }],
]) test(`Schema: ungültig bei ${name}`, () => assert.equal(edit(fn), false));
