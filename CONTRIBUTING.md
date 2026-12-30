# Kuratierung

Jeder Eintrag muss alle Punkte erfüllen. Der PR enthält die abgehakte Liste (Vorlage:
`.github/pull_request_template.md`). Grundlage: Spezifikation v3.2, Kapitel 9.

## Aufnahmekriterien

**Ohne Käufe**
- [ ] Kein Echtgeld, keine Abos, keine kaufbare Währung, keine Spenden-Wall im Spiel.
- [ ] Spielwährung (Gold, Credits) nur erspielbar.

**Ohne Demo**
- [ ] Vollständiges Spiel: keine gesperrten Inhalte, kein Zeitlimit, kein Hinweis auf eine kostenpflichtige Vollversion.
- [ ] `hasDemoOrLite: false`.

**Ohne Werbung und Tracking**
- [ ] Keine Werbung im Spiel. Falls doch: nur dokumentiert, mit `inGameAds: true`, und nur für Fremdtitel nach Rücksprache.
- [ ] Kein Analytics oder Tracking ohne eigene Consent-Lösung. Netzwerk-Tab beim Spielen prüfen.
- [ ] Keine Schriften oder Skripte von Fremd-Hosts (Google Fonts, CDNs) bei eigenen Titeln.

**Technik**
- [ ] Läuft in der Android-WebView mit Touch (Testgerät oder Chrome-Geräteemulation).
- [ ] `offline: true` nur, wenn das Spiel nach dem ersten Start ohne Netz startet (Service Worker).
- [ ] `orientation` und `durationMin` stimmen.
- [ ] `saveInfo` beschreibt ehrlich, wo der Spielstand liegt.
- [ ] `truegamesProgress: true` nur, wenn das Spiel `localStorage['truegames.progress']` im Format v1 schreibt (Kap. 19.3, Beschreibung in [`docs/progress.md`](docs/progress.md)) und eine echte Datei aus dem Spiel `npm run check-progress -- <datei>` besteht.

**Inhalt und Recht**
- [ ] Inhalte höchstens USK 12; `ageRating.usk` gesetzt.
- [ ] Ab `usk: 6`: Das Spiel zeigt selbst einen Hinweis zur Altersfreigabe bzw. zu seinen Inhalten (z. B. auf dem Startbildschirm oder unter „Info“). TrueGames ist ab 13 freigegeben; die Altersangabe im Katalog ersetzt den Hinweis im Spiel nicht.
- [ ] Eigener Titel (`isOwnTitle: true`) **oder** SPDX-Lizenz in `license` **oder** schriftliche Erlaubnis unter `docs/permissions/<id>.md` (`permissionRef`).
- [ ] Keine fremden Marken in Titel, Icon oder Screenshots.
- [ ] Keine HTML5-Portale mit eigenem Ad-SDK.

## Beta

Eine Beta ist ein eigenes Spiel, das schon Spaß macht, aber noch wächst. Alle anderen Regeln gelten
unverändert: ohne Käufe, ohne Werbung, ohne Tracking, nichts gegen Geld gesperrt.

- [ ] Nur eigene Titel (`isOwnTitle: true`).
- [ ] Das Spiel läuft stabil. Der vorhandene Teil hat einen Anfang und ein Ende und lässt sich durchspielen.
- [ ] Der Titel endet in beiden Sprachen auf „ (Beta)“. Die App zeigt Tags nur in der Suche, den Titel überall.
- [ ] `Beta` ist der erste Tag, auf Deutsch und Englisch.
- [ ] Die Beschreibung beginnt mit „Beta:“ und nennt, was noch kommt.
- [ ] `saveInfo` sagt es, wenn sich der Spielstand noch nicht als Datei sichern lässt.
- [ ] `hasDemoOrLite: false` bleibt. Eine Beta ist keine Demo: Es gibt keine bezahlte Vollversion.

Mit der fertigen Version entfallen Zusatz, Tag und Satz. Die `id` bleibt, damit Fortschritt und Bibliothek erhalten bleiben.

## Prüfung dokumentieren

- `iapCheckedAt` = Datum des Durchspielens, `iapCheckedVersion` = Version oder Commit des Spiels.
- Re-Check spätestens nach 90 Tagen. Danach blendet die App das Siegel aus, und `validate` warnt ab Tag 75.
- Eigene Spiele: bei jedem Release neu prüfen und `iapCheckedVersion` anheben.

## Bilder

- Nur WebP. Icon 512×512, höchstens 100 KB. Cover 16:9, mindestens 960 px breit, höchstens 300 KB.
- Screenshots: 1 bis 8 Stück, kurze Seite ≥ 720 px, lange Seite ≤ 2400 px, je höchstens 400 KB.
- Umwandeln zum Beispiel mit `cwebp -q 80 in.png -o out.webp` oder `convert in.png -quality 80 out.webp`.

## Meldung „Käufe im Spiel“

1. Sofort `status: "under_review"` setzen und mergen. Das Siegel verschwindet beim nächsten Abruf.
2. Prüfen. Danach entweder `active` mit neuem `iapCheckedAt` oder `removed`.
3. Notfall ohne Katalog-Build: id in `config/config.v1.json` → `blockedEntryIds`, `configVersion` + 1.
