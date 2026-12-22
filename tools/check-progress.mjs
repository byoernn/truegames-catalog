#!/usr/bin/env node
// Prüft eine Fortschrittsdatei truegames.progress (Format v1), wie die App sie liest.
//   node tools/check-progress.mjs <datei.json> [weitere …]
//   node tools/check-progress.mjs -        (liest von stdin)
// Exit-Code 1, wenn eine Datei Fehler hat. Beschreibung: docs/progress.md
import { readFileSync } from 'node:fs';
import { checkProgress } from './lib/progress.mjs';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('Aufruf: node tools/check-progress.mjs <datei.json> [weitere …] | -');
  process.exit(2);
}

let failed = false;
for (const f of files) {
  const text = f === '-' ? readFileSync(0, 'utf8') : readFileSync(f, 'utf8');
  const { ok, errors, warnings, summary } = checkProgress(text);
  const name = f === '-' ? 'stdin' : f;
  for (const w of warnings) console.warn(`⚠ ${name}: ${w}`);
  if (ok) {
    console.log(`✓ ${name}: gültig (${summary.unlocked}/${summary.achievements} Erfolge, ${summary.stats} Werte, ${summary.bytes} Byte)`);
  } else {
    failed = true;
    for (const e of errors) console.error(`✗ ${name}: ${e}`);
    console.error(`✗ ${name}: Die App ignoriert diese Datei vollständig.`);
  }
}
process.exit(failed ? 1 : 0);
