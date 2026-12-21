// Loads the catalog source (catalog.meta.json + entries/*.json), validates it against
// the schema and the curation rules, and assembles catalog.v1.json.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { webpSize } from './webp.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
const DAY = 24 * 3600 * 1000;

export const LIMITS = Object.freeze({
  icon: { maxBytes: 100 * 1024, width: 512, height: 512 },
  cover: { maxBytes: 300 * 1024, minWidth: 960, ratio: 16 / 9 },
  screenshot: { maxBytes: 400 * 1024, minSide: 720, maxSide: 2400 },
  catalogMaxBytes: 512 * 1024,
  sealDays: 90,
  sealWarnDays: 75,
  expiresDays: 30,
});

let validators;
export function getValidators() {
  if (validators) return validators;
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictTypes: false, strictRequired: false, allowUnionTypes: true });
  addFormats(ajv);
  const catalogSchema = JSON.parse(readFileSync(join(ROOT, 'schema/catalog.v1.schema.json'), 'utf8'));
  const configSchema = JSON.parse(readFileSync(join(ROOT, 'schema/config.v1.schema.json'), 'utf8'));
  ajv.addSchema(catalogSchema);
  validators = {
    catalog: ajv.compile(catalogSchema),
    entry: ajv.getSchema(`${catalogSchema.$id}#/$defs/entry`),
    category: ajv.getSchema(`${catalogSchema.$id}#/$defs/category`),
    config: ajv.compile(configSchema),
  };
  return validators;
}

export function formatAjvErrors(errors, prefix = '') {
  return (errors ?? []).map((e) => `${prefix}${e.instancePath || '/'} ${e.message}${e.params?.allowedValues ? ` (${e.params.allowedValues.join(', ')})` : ''}${e.params?.additionalProperty ? ` („${e.params.additionalProperty}“)` : ''}`);
}

function readJson(file, errors) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    errors.push(`${file}: kein gültiges JSON (${e.message})`);
    return null;
  }
}

/** Reads the source tree. Entries are sorted by id so the output is stable. */
export function loadSource(srcDir = ROOT) {
  const errors = [];
  const meta = readJson(join(srcDir, 'catalog.meta.json'), errors);
  const dir = join(srcDir, 'entries');
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
  const entries = [];
  for (const f of files) {
    const e = readJson(join(dir, f), errors);
    if (e) entries.push({ file: `entries/${f}`, entry: e });
  }
  return { meta, entries, errors };
}

/**
 * Validates meta and entries. Returns { errors, warnings }.
 * Errors block the build; warnings are printed (and fail with --strict).
 */
export function validateSource({ meta, entries }, { srcDir = ROOT, now = new Date() } = {}) {
  const v = getValidators();
  const errors = [];
  const warnings = [];

  if (!meta) return { errors: ['catalog.meta.json fehlt'], warnings };
  if (!Number.isInteger(meta.minAppVersionCode) || meta.minAppVersionCode < 1) errors.push('catalog.meta.json: minAppVersionCode muss eine ganze Zahl ≥ 1 sein');
  const allowedMeta = new Set(['minAppVersionCode', 'categories']);
  for (const k of Object.keys(meta)) if (!allowedMeta.has(k)) errors.push(`catalog.meta.json: unbekanntes Feld „${k}“`);
  const catIds = new Set();
  for (const c of meta.categories ?? []) {
    if (!v.category(c)) errors.push(...formatAjvErrors(v.category.errors, `catalog.meta.json categories[${c?.id ?? '?'}]`));
    if (catIds.has(c.id)) errors.push(`catalog.meta.json: Kategorie „${c.id}“ doppelt`);
    catIds.add(c.id);
  }

  const ids = new Set();
  const usedCats = new Set();
  const featured = [];
  const today = now.toISOString().slice(0, 10);

  for (const { file, entry: e } of entries) {
    const where = `${file}:`;
    if (!v.entry(e)) {
      errors.push(...formatAjvErrors(v.entry.errors, `${where} `));
      continue;
    }
    if (basename(file, '.json') !== e.id) errors.push(`${where} Dateiname muss der id „${e.id}“ entsprechen`);
    if (ids.has(e.id)) errors.push(`${where} id „${e.id}“ doppelt`);
    ids.add(e.id);

    for (const c of e.categories) {
      if (!catIds.has(c)) errors.push(`${where} unbekannte Kategorie „${c}“`);
      if (e.status === 'active') usedCats.add(c);
    }
    if (e.featured) {
      if (e.status !== 'active') errors.push(`${where} featured ist nur für status=active erlaubt`);
      featured.push(e.id);
    }
    if (e.addedAt > today) errors.push(`${where} addedAt liegt in der Zukunft`);
    if (e.iapCheckedAt > today) errors.push(`${where} iapCheckedAt liegt in der Zukunft`);

    // Curation: seal age (FR-3 hides it after 90 days).
    const age = Math.floor((now.getTime() - Date.parse(`${e.iapCheckedAt}T00:00:00Z`)) / DAY);
    if (e.status === 'active' && age > LIMITS.sealDays) warnings.push(`${where} Prüfung ${age} Tage alt – Siegel „Ohne Käufe“ ist in der App ausgeblendet. Re-Check durchführen und iapCheckedAt aktualisieren.`);
    else if (e.status === 'active' && age > LIMITS.sealWarnDays) warnings.push(`${where} Prüfung ${age} Tage alt – Re-Check bald fällig (Siegel läuft nach ${LIMITS.sealDays} Tagen ab).`);

    // Third-party titles need a legal basis.
    if (!e.isOwnTitle && !e.license && !e.permissionRef) errors.push(`${where} Fremdtitel braucht license (SPDX) oder permissionRef`);
    if (e.permissionRef && !existsSync(join(srcDir, e.permissionRef))) errors.push(`${where} permissionRef „${e.permissionRef}“ nicht gefunden`);
    if (!e.isOwnTitle && e.hostedBy === 'self' && !e.license) warnings.push(`${where} Selbst gehosteter Fremdtitel ohne SPDX-Lizenz – Erlaubnis muss das Hosting abdecken.`);

    // Type consistency beyond the schema.
    if (e.web) {
      const host = new URL(e.web.url).hostname;
      if (!e.web.allowedHosts.includes(host)) errors.push(`${where} Host der web.url („${host}“) fehlt in allowedHosts`);
      if (e.web.storageProfile !== `entry-${e.id}`) errors.push(`${where} storageProfile muss „entry-${e.id}“ sein (Kap. 7.6, nach Release nie ändern)`);
      if (e.hostedBy === 'self' && /\.github\.io$/.test(host)) warnings.push(`${where} läuft noch auf ${host} – eigene Subdomain ist Release-Blocker (Kap. 7.6).`);
    }
    if (e.truegamesProgress && e.type === 'android') errors.push(`${where} truegamesProgress gilt nur für Web/PWA`);
    if (!e.title.en || !e.description.en || !e.saveInfo.en) warnings.push(`${where} englische Texte fehlen (Fallback auf Deutsch)`);

    // Assets: must exist, be WebP and respect size limits.
    checkAsset(srcDir, e.icon, 'icon', e.id, errors);
    checkAsset(srcDir, e.cover, 'cover', e.id, errors);
    for (const s of e.screenshots) checkAsset(srcDir, s, 'screenshot', e.id, errors);
  }

  if (featured.length > 1) errors.push(`Genau ein featured-Eintrag erlaubt, gefunden: ${featured.join(', ')}`);
  if (featured.length === 0 && entries.length) warnings.push('Kein featured-Eintrag – die App zeigt dann den neuesten (addedAt) als „Spiel der Woche“.');
  for (const c of catIds) if (!usedCats.has(c)) warnings.push(`Kategorie „${c}“ hat keine aktiven Einträge (App zeigt „Hier ist noch nichts – bald mehr.“)`);

  return { errors, warnings };
}

function checkAsset(srcDir, rel, kind, id, errors) {
  const where = `entries/${id}.json:`;
  if (!rel.startsWith(`assets/${id}/`)) errors.push(`${where} ${kind} „${rel}“ muss unter assets/${id}/ liegen`);
  const file = join(srcDir, rel);
  if (!existsSync(file)) { errors.push(`${where} ${kind} „${rel}“ fehlt`); return; }
  const bytes = statSync(file).size;
  const buf = readFileSync(file);
  const size = webpSize(buf);
  if (!size) { errors.push(`${where} ${kind} „${rel}“ ist kein gültiges WebP`); return; }
  const L = LIMITS[kind];
  if (bytes > L.maxBytes) errors.push(`${where} ${kind} „${rel}“ ist ${Math.round(bytes / 1024)} KB groß (max. ${L.maxBytes / 1024} KB)`);
  if (kind === 'icon' && (size.width !== L.width || size.height !== L.height)) errors.push(`${where} icon muss ${L.width}×${L.height} sein, ist ${size.width}×${size.height}`);
  if (kind === 'cover') {
    if (size.width < L.minWidth) errors.push(`${where} cover muss mindestens ${L.minWidth} px breit sein`);
    if (Math.abs(size.width / size.height - L.ratio) > 0.02) errors.push(`${where} cover muss 16:9 sein, ist ${size.width}×${size.height}`);
  }
  if (kind === 'screenshot') {
    const min = Math.min(size.width, size.height), max = Math.max(size.width, size.height);
    if (min < L.minSide || max > L.maxSide) errors.push(`${where} Screenshot „${rel}“ ${size.width}×${size.height}: kurze Seite ≥ ${L.minSide}, lange Seite ≤ ${L.maxSide}`);
  }
}

/** Assembles the catalog object. Key order is fixed so the bytes are reproducible. */
export function assembleCatalog({ meta, entries }, { catalogVersion, now = new Date() }) {
  const generatedAt = new Date(Math.floor(now.getTime() / 1000) * 1000);
  const expiresAt = new Date(generatedAt.getTime() + LIMITS.expiresDays * DAY);
  const iso = (d) => d.toISOString().replace('.000Z', 'Z');
  return {
    schemaVersion: 1,
    catalogVersion,
    generatedAt: iso(generatedAt),
    expiresAt: iso(expiresAt),
    minAppVersionCode: meta.minAppVersionCode,
    categories: [...meta.categories].sort((a, b) => a.id.localeCompare(b.id)),
    entries: entries.map((x) => ({ ...x.entry, truegamesProgress: x.entry.truegamesProgress ?? false })).sort((a, b) => a.id.localeCompare(b.id)),
  };
}

/** Serialization used for signing: UTF-8, 2-space indent, trailing newline. */
export function serialize(obj) {
  return Buffer.from(`${JSON.stringify(obj, null, 2)}\n`, 'utf8');
}

export { ROOT };
