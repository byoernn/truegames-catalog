// Ed25519 helpers. Formats are chosen so that the Android client can verify with
// Tink (Ed25519Verify with a raw 32-byte public key) or any other plain Ed25519 code:
//   public key  = base64 of the raw 32 bytes
//   private key = base64 of the raw 32-byte seed, or a PKCS#8 PEM
//   signature   = base64 of the raw 64 bytes, over the exact file bytes
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';

const PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');
const SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

export function privateKeyFrom(material) {
  const text = String(material ?? '').trim();
  if (!text) throw new Error('Kein privater Schlüssel angegeben.');
  if (text.startsWith('-----BEGIN')) return createPrivateKey(text);
  const seed = Buffer.from(text, 'base64');
  if (seed.length !== 32) throw new Error(`Privater Schlüssel: 32 Byte erwartet, ${seed.length} erhalten.`);
  return createPrivateKey({ key: Buffer.concat([PKCS8_PREFIX, seed]), format: 'der', type: 'pkcs8' });
}

export function publicKeyFrom(base64Raw) {
  const raw = Buffer.from(String(base64Raw).trim(), 'base64');
  if (raw.length !== 32) throw new Error(`Öffentlicher Schlüssel: 32 Byte erwartet, ${raw.length} erhalten.`);
  return createPublicKey({ key: Buffer.concat([SPKI_PREFIX, raw]), format: 'der', type: 'spki' });
}

export function rawPublicKeyOf(privateKey) {
  const der = createPublicKey(privateKey).export({ format: 'der', type: 'spki' });
  return der.subarray(SPKI_PREFIX.length).toString('base64');
}

export function generateKeyPair() {
  const { privateKey } = generateKeyPairSync('ed25519');
  const der = privateKey.export({ format: 'der', type: 'pkcs8' });
  return {
    privateSeed: der.subarray(PKCS8_PREFIX.length).toString('base64'),
    publicKey: rawPublicKeyOf(privateKey),
  };
}

export function signBytes(bytes, privateKey) {
  return sign(null, bytes, privateKey).toString('base64');
}

export function verifyBytes(bytes, signatureB64, publicKeyB64) {
  const sig = Buffer.from(String(signatureB64).trim(), 'base64');
  if (sig.length !== 64) return false;
  try {
    return verify(null, bytes, publicKeyFrom(publicKeyB64), sig);
  } catch {
    return false;
  }
}
