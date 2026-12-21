# TrueGames-Katalog

**Spiele ohne Werbung, ohne In-App-Käufe und ohne Demo-Version.**

Dieses Repo ist die einzige Quelle für den Katalog der TrueGames-App. Jeder Eintrag ist ein
geprüftes, vollständiges Spiel. Die CI prüft jeden Eintrag gegen Schema und Kuratierungsregeln,
setzt daraus `catalog.v1.json` zusammen, signiert die Datei mit Ed25519 und veröffentlicht sie.
Die App akzeptiert nur Kataloge mit gültiger Signatur und höherer Version.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `catalog.meta.json` | Kategorien, `minAppVersionCode` |
| `entries/<id>.json` | ein Spiel pro Datei; Dateiname = `id` |
| `assets/<id>/` | Icon (512×512), Cover (16:9, ≥ 960 px), 1–8 Screenshots; nur WebP |
| `config/config.v1.json` | Remote-Config (Kap. 5.8). Im MVP (Modus A) ist Werbung aus |
| `schema/` | maßgebliche JSON-Schemas (`catalog.v1`, `config.v1`) |
| `keys/` | **nur öffentliche** Schlüssel (`catalog-1.pub`, `config-1.pub`) |
| `tools/` | Build, Signatur, Prüfung, Linkcheck, Schlüsselerzeugung |
| `test/` | Tests, Fixture-Katalog (Anhang E), signierte Testvektoren für die App |
| `docs/` | Client-Regeln, Erlaubnis-Vorlage |

## Befehle

```bash
npm ci
npm test                 # alle Tests (Schema, Signatur, Klemmregel, Build)
npm run validate         # Katalog prüfen (wie in jedem PR)
npm run build -- --unsigned   # dist/ lokal bauen, ohne Schlüssel
npm run linkcheck        # Spiel-URLs erreichbar?
npm run verify -- dist   # dist/ oder eine https-URL so prüfen, wie die App es tut
node test/fixtures/generate.mjs   # Fixture-Katalog und Testvektoren neu erzeugen
```

## Ein Spiel aufnehmen

1. `entries/<id>.json` anlegen (Vorlage: `entries/querschlaeger.json`), Bilder nach `assets/<id>/`.
2. Kuratierungs-Checkliste in [CONTRIBUTING.md](CONTRIBUTING.md) abarbeiten; das Ergebnis steht im PR.
3. PR öffnen. Die CI muss grün sein. Nach dem Merge wird automatisch signiert und veröffentlicht.

Siegel entfernen (Meldung „Käufe im Spiel“): `status` auf `under_review` setzen, mergen. Die App
blendet das Siegel nach dem nächsten Abruf aus. Sperren ohne Katalog-Update: `blockedEntryIds` in
`config/config.v1.json` und `configVersion` erhöhen.

## Signatur

- Signiert wird die exakte Bytefolge von `catalog.v1.json` (UTF-8, 2 Leerzeichen Einzug, Zeilenumbruch am Ende).
- `catalog.v1.json.sig` enthält die 64-Byte-Signatur als Base64. Öffentliche Schlüssel sind die
  rohen 32 Byte als Base64; das passt zu Tink `Ed25519Verify` und jeder anderen Ed25519-Bibliothek.
- `catalogVersion` = Minuten seit 1970 beim Build, damit streng monoton. Der gebündelte
  Fallback in der App hat Version 0 (`npm run build -- --fallback`).
- `expiresAt` = Build + 30 Tage. Der wöchentliche Lauf signiert neu, damit der Katalog nie abläuft.
- Wie die App prüft, steht in [docs/client.md](docs/client.md).

## Einrichtung (einmalig, durch den Inhaber)

Private Schlüssel erzeugt nur der Inhaber auf dem eigenen Rechner. Sie gehören nie in dieses Repo
und nie in einen Chat.

1. Schlüssel erzeugen und die öffentlichen Teile committen:
   ```bash
   node tools/keygen.mjs catalog-1   # aktiv  → Secret CATALOG_SIGNING_KEY
   node tools/keygen.mjs catalog-2   # Reserve → nur offline aufbewahren, Secret NICHT setzen
   node tools/keygen.mjs config-1    # optional → Secret CONFIG_SIGNING_KEY
   git add keys/*.pub
   ```
2. GitHub → Settings → Environments → `release` anlegen, Secrets `CATALOG_SIGNING_KEY`
   (optional `CONFIG_SIGNING_KEY`) dort speichern. Ohne Config-Schlüssel wird keine
   `config.v1.json` veröffentlicht; die App nutzt dann ihre Standardwerte.
3. Hosting: Ohne Variablen veröffentlicht die CI auf **GitHub Pages** unter
   `https://byoernn.github.io/truegames-catalog/`. Variablen nur für Abweichungen:
   - **Cloudflare Pages** (kostenlos, auch für private Repos): `DEPLOY_TARGET=cloudflare`,
     `CLOUDFLARE_PROJECT=<projekt>`, Secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
   - **GitHub Pages** (Standard): Für private Repos ist dafür ein
     kostenpflichtiger Plan nötig; ein öffentliches Repo geht kostenlos. Die Spezifikation sieht
     ohnehin ein öffentliches Repo vor (Transparenz). Unter Settings → Pages „GitHub Actions“ als Quelle wählen.
   - `CATALOG_BASE_URL` für die Nachprüfung nach dem Deploy (Standard: die GitHub-Pages-Adresse),
     optional `CATALOG_DOMAIN=katalog.<domain>` für die CNAME-Datei (nur GitHub Pages).
4. Beide öffentlichen Katalog-Schlüssel und den Config-Schlüssel in die App einbetten.

Mit `DEPLOY_TARGET=none` prüft die CI nur und veröffentlicht nichts.

## Offene Punkte vor dem Launch

- [ ] Eigene Domain; jedes eigene Spiel auf eigener Subdomain (Kap. 7.6, Release-Blocker). Die
      Einträge zeigen noch auf `byoernn.github.io`. `validate` warnt deshalb.
- [ ] Stack & Siege lädt Schriften noch von Google Fonts. Lokal einbinden wie bei Querschläger.
- [ ] Cover von Querschläger ist ein Platzhalter.
- [ ] Kuratierungs-Durchgang beider Spiele durch den Inhaber bestätigen (`iapCheckedAt`).
- [ ] Startkatalog auf ≥ 20 Titel ausbauen (≥ 10 offline, ≥ 15 auf eigener Domain).
