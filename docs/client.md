# So prüft die App Katalog und Config

Referenzimplementierung: `tools/lib/client.mjs` und `tools/lib/config.mjs`. Die Android-App
(Kotlin, Tink) muss sich genauso verhalten. Die Testvektoren in `test/vectors/` sind die Testliste
für den Kotlin-Port (Definition of Done M1). `manifest.json` nennt je Fall die Datei, die Signatur,
die gespeicherte Version und das erwartete Ergebnis.

## Katalog annehmen

Ablauf in dieser Reihenfolge; der erste Treffer gewinnt:

| # | Prüfung | Ergebnis bei Fehlschlag |
|---|---|---|
| 1 | Ed25519-Signatur über die **rohen Bytes**, vor dem Parsen. Erst Schlüssel 1 (aktiv), dann Schlüssel 2 (Reserve). Leerraum um die Base64-Signatur ignorieren. | `BAD_SIGNATURE` |
| 2 | Gültiges JSON | `NOT_JSON` |
| 3 | `schemaVersion == 1` | `UNKNOWN_MAJOR` |
| 4 | `catalogVersion < gespeichert` | `LOWER_VERSION` |
| 5 | `catalogVersion == gespeichert` | `SAME_VERSION` (nichts zu tun) |
| 6 | `expiresAt` lesbar, `entries` ist eine Liste | `MALFORMED` |
| – | sonst angenommen; `expired = now > expiresAt` | `OK` |

- Bei Ablehnung bleibt der Cache unverändert. Der gebündelte Fallback hat `catalogVersion 0`.
- Ein abgelaufener Katalog wird weiter angezeigt; nur Werbung ist dann aus (`CATALOG_EXPIRED`, im Modus A ohnehin aus).
- Unbekannte Felder ignorieren (`ignoreUnknownKeys = true`), fehlende optionale Felder mit Standardwert (`truegamesProgress = false`).
- Fehlender `en`-Text ⇒ `de`.
- Siegel „Ohne Käufe“ nur, wenn `iapCheckedAt` höchstens 90 ganze Tage zurückliegt.
- Abruf: `catalog.v1.json` mit `If-None-Match`, danach `catalog.v1.json.sig` (kein Index). Bilder nur vom Katalog-Host.

## Config annehmen

1. Signatur mit dem Config-Schlüssel (eigenes Schlüsselpaar). Ungültig oder unsigniert ⇒ verwerfen; dann gilt die letzte gültige Config, sonst die eingebauten Werte.
2. `configVersion` kleiner als gespeichert ⇒ verwerfen. Keine Ablaufzeit.
3. Klemmen gegen die Charta (Kap. 5.8). Remote darf nur verschärfen:
   - `enabled`, `allowVideo`, `banner.*`: logisches UND mit dem eingebauten Wert.
   - `minActiveMinutes`, `cooldownMinutes`, `graceHours`, `graceRounds`, `afterRewardedMinutes`, `rewarded.adFreeHours`: `max(remote, charta)`.
   - `maxPerHour`, `maxPerDay`, `rewarded.maxPerDay`: `min(remote, charta)`.
   - Fehlende oder ungültige Werte (keine ganze Zahl ≥ 0) ⇒ Charta-Wert.
4. Der Charta-Screen zeigt „derzeit strenger als zugesagt“, wenn ein Wert von der Charta abweicht.

## Kotlin-Skizze

```kotlin
val verifier = keys.map { Ed25519Verify(Base64.decode(it, Base64.DEFAULT)) }
fun verify(bytes: ByteArray, sigB64: String): Int =
    verifier.indexOfFirst { v ->
        runCatching { v.verify(Base64.decode(sigB64.trim(), Base64.DEFAULT), bytes) }.isSuccess
    }
```
