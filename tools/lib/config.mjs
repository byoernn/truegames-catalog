// Remote config: clamp rule from spec v3.2, chapter 5.8. Remote may only tighten.
// Reference for the Kotlin port; see test/config.test.mjs.
import { verifyBytes } from './ed25519.mjs';

/** Values the app promises in the fairness charter (built into the app). */
export const CHARTER = Object.freeze({
  ads: {
    enabled: true,
    banner: { discover: true, detail: true },
    interstitial: {
      enabled: true, minActiveMinutes: 8, cooldownMinutes: 15, maxPerHour: 2, maxPerDay: 4,
      graceHours: 48, graceRounds: 3, afterRewardedMinutes: 30, allowVideo: true,
    },
    rewarded: { enabled: true, maxPerDay: 4, adFreeHours: 3 },
  },
  blockedEntryIds: [],
  disableWebAddForHosts: [],
});

const isInt = (v) => Number.isInteger(v) && v >= 0;
const and = (remote, builtIn) => builtIn && remote !== false; // missing remote => built-in
const atLeast = (remote, builtIn) => (isInt(remote) ? Math.max(remote, builtIn) : builtIn);
const atMost = (remote, builtIn) => (isInt(remote) ? Math.min(remote, builtIn) : builtIn);

/** Returns the effective config and whether it is stricter than the charter. */
export function clampConfig(remote, charter = CHARTER) {
  const r = remote?.ads ?? {};
  const ri = r.interstitial ?? {};
  const rr = r.rewarded ?? {};
  const c = charter.ads;
  const effective = {
    configVersion: remote?.configVersion ?? 0,
    ads: {
      enabled: and(r.enabled, c.enabled),
      banner: {
        discover: and(r.banner?.discover, c.banner.discover),
        detail: and(r.banner?.detail, c.banner.detail),
      },
      interstitial: {
        enabled: and(ri.enabled, c.interstitial.enabled),
        allowVideo: and(ri.allowVideo, c.interstitial.allowVideo),
        minActiveMinutes: atLeast(ri.minActiveMinutes, c.interstitial.minActiveMinutes),
        cooldownMinutes: atLeast(ri.cooldownMinutes, c.interstitial.cooldownMinutes),
        graceHours: atLeast(ri.graceHours, c.interstitial.graceHours),
        graceRounds: atLeast(ri.graceRounds, c.interstitial.graceRounds),
        afterRewardedMinutes: atLeast(ri.afterRewardedMinutes, c.interstitial.afterRewardedMinutes),
        maxPerHour: atMost(ri.maxPerHour, c.interstitial.maxPerHour),
        maxPerDay: atMost(ri.maxPerDay, c.interstitial.maxPerDay),
      },
      rewarded: {
        enabled: and(rr.enabled, c.rewarded.enabled),
        maxPerDay: atMost(rr.maxPerDay, c.rewarded.maxPerDay),
        adFreeHours: atLeast(rr.adFreeHours, c.rewarded.adFreeHours),
      },
    },
    blockedEntryIds: Array.isArray(remote?.blockedEntryIds) ? remote.blockedEntryIds.filter((s) => typeof s === 'string') : [],
    disableWebAddForHosts: Array.isArray(remote?.disableWebAddForHosts) ? remote.disableWebAddForHosts.filter((s) => typeof s === 'string') : [],
  };
  return { effective, stricterThanCharter: differs(effective.ads, c) };
}

function differs(a, b) {
  if (typeof a !== 'object' || a === null) return a !== b;
  return Object.keys(b).some((k) => differs(a[k], b[k]));
}

/**
 * Accept or reject a downloaded config. Invalid or unsigned => built-in defaults
 * (if nothing was stored before); lower version => keep the stored one. No expiry.
 */
export function evaluateConfig({ bytes, signature, publicKeys, storedVersion }) {
  if (!signature || !publicKeys.some((k) => verifyBytes(bytes, signature, k))) {
    return { accepted: false, reason: 'BAD_SIGNATURE' };
  }
  let cfg;
  try { cfg = JSON.parse(Buffer.from(bytes).toString('utf8')); } catch { return { accepted: false, reason: 'NOT_JSON' }; }
  if (!Number.isInteger(cfg?.configVersion)) return { accepted: false, reason: 'MALFORMED' };
  if (cfg.configVersion < storedVersion) return { accepted: false, reason: 'LOWER_VERSION' };
  if (cfg.configVersion === storedVersion) return { accepted: false, reason: 'SAME_VERSION' };
  return { accepted: true, reason: 'OK', ...clampConfig(cfg) };
}
