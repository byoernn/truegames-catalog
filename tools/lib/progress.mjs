// Checks a truegames.progress file (format v1) like the Android app does.
// Reference: truegames-android, core/model/.../Progress.kt (ProgressFile.parse).
// The app ignores the whole file on any error. This checker is a little stricter
// than the app (types must match exactly) and also warns about values the app drops.

export const PROGRESS_KEY = 'truegames.progress';
export const LIMITS = Object.freeze({ maxBytes: 64 * 1024, maxAchievements: 200, maxStats: 10, maxTitle: 60, futureToleranceMs: 5 * 60 * 1000 });

const ID = /^[a-z0-9_]{1,40}$/;
const STAT_ID = /^[A-Za-z0-9_]{1,40}$/;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?Z$/;
const INT_MAX = 2 ** 31 - 1;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * @param {string} text  content of localStorage['truegames.progress']
 * @param {{now?: Date}} [opt]
 * @returns {{ok: boolean, errors: string[], warnings: string[], summary?: object}}
 */
export function checkProgress(text, { now = new Date() } = {}) {
  const errors = [];
  const warnings = [];
  const done = (summary) => ({ ok: errors.length === 0, errors, warnings, ...(errors.length ? {} : { summary }) });

  if (typeof text !== 'string' || text.trim() === '') { errors.push('Datei ist leer.'); return done(); }
  const bytes = Buffer.byteLength(text, 'utf8');
  if (bytes > LIMITS.maxBytes) { errors.push(`Datei ist ${bytes} Byte groß, erlaubt sind höchstens ${LIMITS.maxBytes}.`); return done(); }

  let root;
  try { root = JSON.parse(text); } catch (e) { errors.push(`Kein gültiges JSON: ${e.message}`); return done(); }
  if (!isObj(root)) { errors.push('Die oberste Ebene muss ein JSON-Objekt sein.'); return done(); }
  if (root.v !== 1) { errors.push(`"v" muss die Zahl 1 sein, gefunden: ${JSON.stringify(root.v)}.`); return done(); }

  const limit = now.getTime() + LIMITS.futureToleranceMs;

  const loc = (o, where) => {
    if (!isObj(o)) { errors.push(`${where}: muss ein Objekt {"de": …, "en": …} sein.`); return null; }
    if (typeof o.de !== 'string' || o.de === '') { errors.push(`${where}.de: Pflicht, nicht leerer Text.`); return null; }
    if (o.de.length > LIMITS.maxTitle) errors.push(`${where}.de: höchstens ${LIMITS.maxTitle} Zeichen, gefunden ${o.de.length}.`);
    if (o.en !== undefined) {
      if (typeof o.en !== 'string') warnings.push(`${where}.en: muss Text sein oder fehlen. Die App ignoriert den Wert und zeigt Deutsch.`);
      else if (o.en === '') warnings.push(`${where}.en: ist leer. Die App zeigt dann auf Englisch einen leeren Text. Besser weglassen.`);
      else if (o.en.length > LIMITS.maxTitle) errors.push(`${where}.en: höchstens ${LIMITS.maxTitle} Zeichen, gefunden ${o.en.length}.`);
    }
    return o;
  };
  const instant = (v, where) => {
    if (v === undefined || v === null) return null;
    if (typeof v !== 'string' || !INSTANT.test(v) || Number.isNaN(Date.parse(v))) {
      errors.push(`${where}: muss ein Zeitpunkt in UTC sein, z. B. "2026-12-22T14:05:00Z", gefunden: ${JSON.stringify(v)}.`);
      return null;
    }
    return Date.parse(v);
  };

  // achievements
  let achievements = [];
  if (root.achievements !== undefined) {
    if (!Array.isArray(root.achievements)) errors.push('"achievements" muss eine Liste sein. (Die App sieht sonst keine Erfolge.)');
    else achievements = root.achievements;
  }
  if (achievements.length > LIMITS.maxAchievements) errors.push(`Höchstens ${LIMITS.maxAchievements} Erfolge, gefunden ${achievements.length}.`);
  const seen = new Set();
  let unlocked = 0;
  achievements.forEach((a, i) => {
    const w = `achievements[${i}]`;
    if (!isObj(a)) { errors.push(`${w}: muss ein Objekt sein.`); return; }
    if (typeof a.id !== 'string' || !ID.test(a.id)) errors.push(`${w}.id: 1–40 Zeichen aus a–z, 0–9 und _, gefunden: ${JSON.stringify(a.id)}.`);
    else if (seen.has(a.id)) errors.push(`${w}.id: "${a.id}" kommt doppelt vor.`);
    else seen.add(a.id);
    loc(a.title, `${w}.title`);
    const at = instant(a.unlockedAt, `${w}.unlockedAt`);
    if (at !== null) {
      unlocked++;
      if (at > limit) errors.push(`${w}.unlockedAt liegt in der Zukunft.`);
    }
  });

  // stats
  let stats = {};
  if (root.stats !== undefined) {
    if (!isObj(root.stats)) errors.push('"stats" muss ein Objekt sein. (Die App sieht sonst keine Werte.)');
    else stats = root.stats;
  }
  const statKeys = Object.keys(stats);
  if (statKeys.length > LIMITS.maxStats) errors.push(`Höchstens ${LIMITS.maxStats} Werte in "stats", gefunden ${statKeys.length}.`);
  for (const k of statKeys) {
    const w = `stats.${k}`;
    if (!STAT_ID.test(k)) errors.push(`${w}: Schlüssel 1–40 Zeichen aus A–Z, a–z, 0–9 und _.`);
    const s = stats[k];
    if (!isObj(s)) { errors.push(`${w}: muss ein Objekt {"label": …, "value": …} sein.`); continue; }
    loc(s.label, `${w}.label`);
    if (!Number.isSafeInteger(s.value)) errors.push(`${w}.value: muss eine ganze Zahl sein, gefunden: ${JSON.stringify(s.value)}.`);
  }

  // top level
  instant(root.updatedAt, 'updatedAt');
  if (root.updatedAt === undefined) warnings.push('"updatedAt" fehlt. Empfohlen: Zeitpunkt der letzten Änderung.');
  if (root.xp !== undefined && !(Number.isSafeInteger(root.xp) && root.xp >= 0)) warnings.push(`"xp" muss eine ganze Zahl ≥ 0 sein. Die App ignoriert den Wert ${JSON.stringify(root.xp)}.`);
  if (root.level !== undefined && !(Number.isInteger(root.level) && root.level >= 0 && root.level <= INT_MAX)) warnings.push(`"level" muss eine ganze Zahl ≥ 0 sein. Die App ignoriert den Wert ${JSON.stringify(root.level)}.`);
  if (root.levelTitle !== undefined) loc(root.levelTitle, 'levelTitle');

  return done({ achievements: achievements.length, unlocked, stats: statKeys.length, bytes });
}
