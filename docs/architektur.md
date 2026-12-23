# Architektur des TrueGames-Katalogs

Stand: 23.12.2026 · Status: abgenommen · Gliederung nach arc42, Schreibregeln: [schreibregeln.md](schreibregeln.md)

## 1. Einführung und Ziele

### 1.1 Aufgabe

Dieses Repo ist die einzige Quelle für den Katalog der TrueGames-App. Jeder Eintrag beschreibt ein geprüftes, vollständiges Spiel ohne Werbung, ohne In-App-Käufe und ohne Demo-Version. Die CI prüft die Einträge, setzt daraus `catalog.v1.json` zusammen, signiert die Datei und veröffentlicht sie auf GitHub Pages.

Die verbindliche Anforderung ist das Anforderungskonzept v3.2 (`anforderungen_v3_2.md`, Konzept-Ordner des Inhabers, nicht im Repo), vor allem Kapitel 5.8, 7 und 9.

### 1.2 Qualitätsziele

| Nr. | Ziel | Bedeutung |
| --- | --- | --- |
| Q1 | Echtheit | Die App nimmt nur einen Katalog an, den der Schlüssel des Inhabers signiert hat. |
| Q2 | Kuratierung | Jeder Eintrag erfüllt die Liste in [CONTRIBUTING.md](../CONTRIBUTING.md). Die CI lehnt fehlerhafte Einträge ab. |
| Q3 | Transparenz | Das Repo ist öffentlich. Jede Änderung am Katalog ist ein Commit. |
| Q4 | Verfügbarkeit | Statisches Hosting ohne eigenen Server. Der Katalog läuft nie ab, weil ein wöchentlicher Lauf neu signiert. |

### 1.3 Beteiligte

| Wer | Rolle |
| --- | --- |
| Inhaber (GitHub `byoernn`) | Kuratiert, gibt Merges frei, hält die privaten Schlüssel |
| App-Session | Pflegt Einträge und die Prüfregeln, gleicht sie mit der App ab |
| Spiel-Sessions | Liefern Texte, Bilder und Daten für ihren Eintrag |

## 2. Randbedingungen

| Vorgabe | Wert |
| --- | --- |
| Laufzeit | Node.js 22, ES-Module, keine Laufzeit-Abhängigkeit außer den Prüfwerkzeugen |
| Signatur | Ed25519, öffentliche Schlüssel als rohe 32 Byte in Base64 |
| Bilder | Nur WebP, Größen in [CONTRIBUTING.md](../CONTRIBUTING.md) |
| Hosting | GitHub Pages, `https://byoernn.github.io/truegames-catalog/` |
| Geheimnisse | Private Schlüssel nur im GitHub-Environment `release`, nie im Repo und nie in einem Chat |
| Sprache der Doku | Deutsch nach [schreibregeln.md](schreibregeln.md) |

## 3. Kontextabgrenzung

| Nachbar | Schnittstelle | Richtung |
| --- | --- | --- |
| TrueGames-App | Liest `catalog.v1.json`, `.sig`, `config.v1.json`, `.sig` und Bilder | App liest |
| Spiel-Hosts (`*.byoernn.workers.dev`) | `npm run linkcheck` prüft, ob `web.url` antwortet | Repo prüft |
| Spiele | Schreiben `localStorage['truegames.progress']` nach [progress.md](progress.md) | App liest |
| GitHub Actions | `validate.yml` und `deploy.yml` | Repo |

Nicht Teil des Katalogs: die Spiele selbst, Konten, Spielstände.

## 4. Lösungsstrategie

- **Eine Datei je Spiel:** `entries/<id>.json`. Der Dateiname ist die `id`.
- **Schema vor Regeln:** JSON-Schemas in `schema/` sind maßgeblich. Kuratierungsregeln in `tools/lib/catalog.mjs` prüfen zusätzlich.
- **Signatur über rohe Bytes:** Die App prüft die Bytefolge vor dem Parsen. So gibt es keinen Streit über Leerzeichen.
- **Monotone Version:** `catalogVersion` = Minuten seit 1970 beim Build. Die App übernimmt nur eine höhere Version.
- **Referenz-Client in JavaScript:** `tools/lib/client.mjs` verhält sich wie die App. Testvektoren in `test/vectors/` halten beide gleich.

## 5. Bausteinsicht

| Pfad | Aufgabe |
| --- | --- |
| `catalog.meta.json` | Kategorien, `minAppVersionCode` |
| `entries/<id>.json` | Ein Spiel |
| `assets/<id>/` | Icon, Cover, 1 bis 8 Screenshots |
| `config/config.v1.json` | Remote-Config. In Modus A ist Werbung aus. Sperrliste `blockedEntryIds`. |
| `schema/` | `catalog.v1`, `config.v1`, `progress.v1` |
| `keys/` | Nur öffentliche Schlüssel (`catalog-1.pub`) |
| `tools/build.mjs` | Prüft, setzt `catalog.v1.json` zusammen, signiert, schreibt `dist/` |
| `tools/verify.mjs` | Prüft `dist/` oder eine `https`-Adresse so wie die App |
| `tools/linkcheck.mjs` | Prüft, ob die Spiel-Adressen antworten |
| `tools/check-progress.mjs` | Prüft eine echte Fortschrittsdatei aus einem Spiel |
| `tools/keygen.mjs` | Erzeugt ein Schlüsselpaar, nur auf dem Rechner des Inhabers |
| `tools/lib/` | `catalog.mjs` (Regeln), `client.mjs` (Annahme wie in der App), `config.mjs` (Klemmregeln), `ed25519.mjs`, `progress.mjs`, `webp.mjs` |
| `test/` | Tests, Fixture-Katalog, signierte Testvektoren für die App |

## 6. Laufzeitsicht

### 6.1 Ein Spiel aufnehmen

1. Lege `entries/<id>.json` an. Vorlage: `entries/querschlaeger.json`.
2. Lege die Bilder nach `assets/<id>/`.
3. Führe `npm run validate` aus.
4. Öffne einen PR mit der abgehakten Liste aus [CONTRIBUTING.md](../CONTRIBUTING.md).
5. `validate.yml` muss grün sein. Nach dem Merge signiert und veröffentlicht `deploy.yml`.

### 6.2 Veröffentlichen

1. `deploy.yml` startet bei jedem Push auf `main` und jeden Montag um 04:17 UTC.
2. `tools/build.mjs` prüft alle Einträge und schreibt `dist/catalog.v1.json`.
3. Der Lauf signiert mit `CATALOG_SIGNING_KEY` aus dem Environment `release`. `expiresAt` = Build + 30 Tage.
4. Der Lauf veröffentlicht `dist/` auf GitHub Pages.
5. `tools/verify.mjs` prüft danach die veröffentlichte Adresse.

### 6.3 Siegel entfernen

1. Setze bei einer Meldung „Käufe im Spiel“ `status` auf `under_review` und merge. Die App blendet das Siegel beim nächsten Abruf aus.
2. Wenn es eilt und kein Build möglich ist: Trage die `id` in `blockedEntryIds` in `config/config.v1.json` ein und erhöhe `configVersion`.

## 7. Verteilungssicht

| Ort | Was |
| --- | --- |
| GitHub Pages | `catalog.v1.json`, `catalog.v1.json.sig`, Bilder, optional `config.v1.json` mit `.sig` |
| GitHub-Environment `release` | Secrets `CATALOG_SIGNING_KEY`, optional `CONFIG_SIGNING_KEY` |
| Rechner des Inhabers | Private Schlüssel, Reserve-Schlüssel `catalog-2` offline |
| TrueGames-App | Mitgelieferter Katalog mit Version 0, öffentliche Schlüssel eingebettet |

Andere Ziele stellt die Variable `DEPLOY_TARGET` ein: `cloudflare` für Cloudflare Pages, `none` nur für die Prüfung. Einrichtung: [README.md](../README.md).

Der Katalog hat keine `version.txt`. Seine Version ist `catalogVersion`, die der Build setzt.

## 8. Querschnittliche Konzepte

### 8.1 Signatur und Annahme

- Signiert wird die exakte Bytefolge von `catalog.v1.json`: UTF-8, 2 Leerzeichen Einzug, Zeilenumbruch am Ende.
- `catalog.v1.json.sig` enthält 64 Byte Signatur als Base64.
- Wie die App annimmt, steht in [client.md](client.md). Die App muss sich genau so verhalten.

### 8.2 Kuratierung

- Die Kriterien stehen in [CONTRIBUTING.md](../CONTRIBUTING.md).
- `iapCheckedAt` darf höchstens 90 Tage alt sein. Sonst blendet die App das Siegel aus. `validate` warnt ab Tag 75.
- Inhalte höchstens USK 12. Ob der Katalog auch USK 16 oder 18 aufnimmt, entscheidet der Inhaber noch.

### 8.3 Sicherheit der Einträge

- `web.url` muss `https` sein. `allowedHosts` nennt die Hosts, die der Player laden darf.
- Jedes eigene Spiel hat eine eigene Origin unter `*.byoernn.workers.dev`. So trennen sich `localStorage` und Cookies.
- `storageProfile` = `entry-<id>`. Die App legt dafür ein eigenes WebView-Profil an.

### 8.4 Fortschritt

Spiele mit `truegamesProgress: true` schreiben `localStorage['truegames.progress']` im Format v1. Format: [progress.md](progress.md), Schema: `schema/progress.v1.schema.json`.

## 9. Architekturentscheidungen

| Nr. | Datum | Entscheidung | Begründung | Verworfen |
| --- | --- | --- | --- | --- |
| K1 | 21.12.2026 | Statischer, signierter Katalog | Kein Server, keine Kosten, prüfbar | Katalog-API |
| K2 | 21.12.2026 | Ed25519 mit aktivem und Reserve-Schlüssel | Schlüsselwechsel ohne App-Update | Ein Schlüssel |
| K3 | 21.12.2026 | Version = Minuten seit 1970 | Streng monoton ohne Zähler im Repo | Laufende Nummer |
| K4 | 21.12.2026 | Hosting auf GitHub Pages | Kostenlos für öffentliche Repos | Cloudflare Pages (bleibt als Option) |
| K5 | 22.12.2026 | Jedes Spiel auf eigener Origin unter `workers.dev` | Getrennter Speicher je Spiel | Pfade unter `byoernn.github.io` |

## 10. Qualitätsanforderungen

| Szenario | Prüfung |
| --- | --- |
| Ein Eintrag verletzt das Schema. Der PR wird rot. | `test/schema.test.mjs`, `npm run validate` |
| Ein Katalog mit falscher Signatur. Die App lehnt ab. | `test/client.test.mjs`, Testvektoren |
| Eine Remote-Config will Werbung lockern. Die Klemmregel verhindert das. | `test/config.test.mjs` |
| Der Build ist reproduzierbar signierbar. | `test/build.test.mjs` |
| Eine Fortschrittsdatei weicht vom Format ab. | `test/progress.test.mjs`, `test/progress-schema.test.mjs` |

Vor jedem Merge müssen `npm test` und `npm run validate` fehlerfrei laufen.

## 11. Risiken und technische Schulden

| Risiko | Gegenmaßnahme |
| --- | --- |
| Der private Schlüssel geht verloren. | Reserve-Schlüssel `catalog-2` offline beim Inhaber. Die App kennt beide öffentlichen Schlüssel. |
| Ein Spiel ändert sich nach der Prüfung und zeigt Käufe. | Re-Check nach 90 Tagen, Meldeweg mit `under_review` und `blockedEntryIds` |
| Der Startkatalog ist klein (5 Titel). | Weitere Spiele aufnehmen, Ziel laut Konzept mindestens 20. |
| Kein eigener Domainname | Spiele liegen auf `workers.dev`. Ein Umzug braucht neue Einträge und ein Katalog-Update. |

## 12. Glossar

| Begriff | Bedeutung |
| --- | --- |
| `allowedHosts` | Hosts, die der Player für einen Eintrag laden darf |
| `catalogVersion` | Version des Katalogs, Minuten seit 1970 beim Build |
| Config | Signierte Remote-Config (`config.v1.json`), darf nur verschärfen |
| Eintrag | Ein Spiel im Katalog, Datei `entries/<id>.json` |
| Fortschritt | Datei `truegames.progress` eines Spiels, Format v1 |
| Katalog | Signierte Datei `catalog.v1.json` mit allen Einträgen |
| Klemmregel | Regel, nach der die App Werte der Config gegen die Charta begrenzt |
| Kuratierung | Prüfung eines Spiels gegen die Liste in `CONTRIBUTING.md` |
| Origin | Schema, Host und Port einer Adresse. Bestimmt, welchen Speicher eine Seite sieht. |
| Siegel | Hinweis „Ohne Käufe“ in der App, nur bei gültigem `iapCheckedAt` |
| Testvektor | Signierte Beispieldatei mit erwartetem Ergebnis für die App |
