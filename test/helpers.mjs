import { mkdtempSync, cpSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const FIXTURE_SRC = new URL('./fixtures/src/', import.meta.url).pathname;
export const VECTORS = new URL('./vectors/', import.meta.url).pathname;
export const NOW = new Date('2026-12-21T10:00:00Z');

/** Copies the fixture source to a temp dir and applies `mutate(dir)`. */
export function tempSource(mutate) {
  const dir = mkdtempSync(join(tmpdir(), 'tg-cat-'));
  cpSync(FIXTURE_SRC, dir, { recursive: true });
  mutate?.(dir);
  return dir;
}

export function editEntry(dir, id, fn) {
  const f = join(dir, 'entries', `${id}.json`);
  const e = JSON.parse(readFileSync(f, 'utf8'));
  fn(e);
  writeFileSync(f, JSON.stringify(e, null, 2));
}
