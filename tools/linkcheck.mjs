#!/usr/bin/env node
// Checks that every active web entry is reachable over https and serves HTML.
//   node tools/linkcheck.mjs [--timeout 15000]
// Android entries: checks that the Play page exists (HTTP 200).
import { parseArgs } from 'node:util';
import { loadSource } from './lib/catalog.mjs';

const { values: opt } = parseArgs({ options: { timeout: { type: 'string', default: '15000' } } });
const { entries } = loadSource();
let failed = 0;

async function check(url, expectHtml) {
  const ctrl = AbortSignal.timeout(Number(opt.timeout));
  const res = await fetch(url, { redirect: 'follow', signal: ctrl, headers: { 'user-agent': 'TrueGamesCatalogLinkCheck/1.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (!res.url.startsWith('https://')) throw new Error(`Weiterleitung auf unsicheres Ziel ${res.url}`);
  if (expectHtml && !(res.headers.get('content-type') ?? '').includes('text/html')) throw new Error(`kein HTML (${res.headers.get('content-type')})`);
  return res.status;
}

for (const { entry: e } of entries) {
  if (e.status !== 'active' && e.status !== 'under_review') continue;
  const url = e.web?.url ?? e.android?.playUrl;
  try {
    const status = await check(url, Boolean(e.web));
    console.log(`✓ ${e.id}: ${url} (${status})`);
  } catch (err) {
    failed++;
    console.error(`✗ ${e.id}: ${url} – ${err.cause?.code ?? err.message}`);
  }
}
process.exit(failed ? 1 : 0);
