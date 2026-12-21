// Reference implementation of the client-side acceptance rules (spec v3.2, FR-2 and 7.4).
// The Kotlin client must behave exactly like this; test/client.test.mjs is the
// test list to port 1:1 (Definition of Done M1).
import { verifyBytes } from './ed25519.mjs';

export const SUPPORTED_SCHEMA_MAJOR = 1;

export const Reason = Object.freeze({
  OK: 'OK',
  BAD_SIGNATURE: 'BAD_SIGNATURE',
  NOT_JSON: 'NOT_JSON',
  UNKNOWN_MAJOR: 'UNKNOWN_MAJOR',
  LOWER_VERSION: 'LOWER_VERSION',
  SAME_VERSION: 'SAME_VERSION',
  MALFORMED: 'MALFORMED',
});

/**
 * @param {object} p
 * @param {Uint8Array} p.bytes           exact bytes of catalog.v1.json as downloaded
 * @param {string} p.signature           content of catalog.v1.json.sig (base64)
 * @param {string[]} p.publicKeys        embedded keys (active + reserve), base64 raw
 * @param {number} p.storedVersion       catalogVersion of the cached catalog (bundled = 0)
 * @param {Date} [p.now]
 * @returns {{accepted: boolean, reason: string, catalog?: object, expired?: boolean, keyIndex?: number}}
 */
export function evaluateCatalog({ bytes, signature, publicKeys, storedVersion, now = new Date() }) {
  // 1. Signature over the exact bytes, before any parsing.
  const keyIndex = publicKeys.findIndex((k) => verifyBytes(bytes, signature, k));
  if (keyIndex < 0) return { accepted: false, reason: Reason.BAD_SIGNATURE };

  let catalog;
  try {
    catalog = JSON.parse(Buffer.from(bytes).toString('utf8'));
  } catch {
    return { accepted: false, reason: Reason.NOT_JSON };
  }

  // 2. Major version: unknown majors are dropped, the cache stays.
  if (!Number.isInteger(catalog?.schemaVersion) || catalog.schemaVersion !== SUPPORTED_SCHEMA_MAJOR) {
    return { accepted: false, reason: Reason.UNKNOWN_MAJOR };
  }

  // 3. Monotonic version: lower is rejected (rollback), equal is a no-op.
  if (!Number.isInteger(catalog.catalogVersion)) return { accepted: false, reason: Reason.MALFORMED };
  if (catalog.catalogVersion < storedVersion) return { accepted: false, reason: Reason.LOWER_VERSION };
  if (catalog.catalogVersion === storedVersion) return { accepted: false, reason: Reason.SAME_VERSION };

  const expiresAt = Date.parse(catalog.expiresAt);
  if (Number.isNaN(expiresAt) || !Array.isArray(catalog.entries)) return { accepted: false, reason: Reason.MALFORMED };

  // 4. Expired catalogs are still shown; only ads are switched off (CATALOG_EXPIRED).
  return { accepted: true, reason: Reason.OK, catalog, expired: now.getTime() > expiresAt, keyIndex };
}

/** Text fallback: missing `en` falls back to `de` (spec 6, i18n). */
export function localized(text, lang) {
  if (!text) return '';
  return text[lang] ?? text.de;
}

/** Seal "Keine Käufe" is hidden when the check is older than 90 days (FR-3). */
export function sealVisible(entry, now = new Date()) {
  const checked = Date.parse(`${entry.iapCheckedAt}T00:00:00Z`);
  if (Number.isNaN(checked)) return false;
  // Whole days since the check; day 90 still shows the seal.
  return Math.floor((now.getTime() - checked) / (24 * 3600 * 1000)) <= 90;
}
