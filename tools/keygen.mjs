#!/usr/bin/env node
// Generates an Ed25519 key pair for the catalog or the config.
//   node tools/keygen.mjs catalog-1      (active catalog key)
//   node tools/keygen.mjs catalog-2      (reserve key, keep offline only)
//   node tools/keygen.mjs config-1
// Writes ONLY the public key to keys/<name>.pub. The private seed is printed once:
// store it as a GitHub secret in the environment "release" (CATALOG_SIGNING_KEY or
// CONFIG_SIGNING_KEY) and keep an offline copy (spec 7.8). Never commit it.
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { generateKeyPair } from './lib/ed25519.mjs';
import { ROOT } from './lib/catalog.mjs';

const name = process.argv[2];
if (!/^(catalog|config)-\d+$/.test(name ?? '')) {
  console.error('Aufruf: node tools/keygen.mjs <catalog-N|config-N>');
  process.exit(1);
}
const file = join(ROOT, 'keys', `${name}.pub`);
if (existsSync(file)) { console.error(`${file} existiert schon – Schlüssel werden nie überschrieben.`); process.exit(1); }
const { privateSeed, publicKey } = generateKeyPair();
mkdirSync(join(ROOT, 'keys'), { recursive: true });
writeFileSync(file, `${publicKey}\n`);
console.log(`Public Key geschrieben: keys/${name}.pub\n  ${publicKey}\n`);
console.log('PRIVATER SCHLÜSSEL – nur einmal angezeigt, nicht committen, nicht in Chats einfügen:');
console.log(`  ${privateSeed}\n`);
console.log(`Als Secret speichern: gh secret set ${name.startsWith('catalog') ? 'CATALOG' : 'CONFIG'}_SIGNING_KEY --env release`);
console.log('Den Public Key zusätzlich in die App einbetten (aktiv + Reserve).');
