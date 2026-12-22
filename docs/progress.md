# Fortschrittsdatei `truegames.progress` (Format v1)

Ein Spiel kann seinen Fortschritt für die TrueGames-App bereitstellen. Die App zeigt dann
Erfolge, Werte und das Level des Spiels in der Bibliothek an. Die Datei ist freiwillig.
Ohne sie läuft das Spiel in der App genauso.

Grundlage: Spezifikation Kapitel 19.3. Maßgeblich ist die Prüfung in der App:
`truegames-android`, Datei `core/model/src/main/kotlin/io/github/byoernn/truegames/model/Progress.kt`.

## So liest die App die Datei

- Das Spiel schreibt einen JSON-Text in `localStorage['truegames.progress']`.
- Die App liest die Datei nur, wenn der Katalog-Eintrag `truegamesProgress: true` hat.
- Die App liest die Datei, wenn das Spiel pausiert oder beendet wird. Sie liest nur, wenn die
  WebView gerade auf dem Host des Spiels ist (gleiche Herkunft wie `web.url`).
- Bei einem Fehler ignoriert die App die **ganze** Datei. Es gibt keine teilweise Übernahme.
- Die App sendet die Datei nicht weiter. Sie speichert sie nur auf dem Gerät.
- Neue Erfolge erkennt die App so: Eine `id` hat jetzt `unlockedAt`, beim letzten Lesen nicht.
  Die App meldet dann zum Beispiel „2 neue Erfolge“.

## Aufbau

```json
{
  "v": 1,
  "updatedAt": "2026-12-22T14:05:00Z",
  "xp": 1250,
  "level": 4,
  "levelTitle": { "de": "Riftmancer", "en": "Riftmancer" },
  "achievements": [
    { "id": "erster_sieg", "title": { "de": "Erster Sieg", "en": "First win" }, "unlockedAt": "2026-12-20T18:30:00Z" },
    { "id": "ki_stufe_4", "title": { "de": "Stufe 4 besiegt", "en": "Beat level 4" }, "unlockedAt": null }
  ],
  "stats": {
    "bestWave": { "label": { "de": "Beste Welle", "en": "Best wave" }, "value": 17 },
    "partien": { "label": { "de": "Partien", "en": "Games" }, "value": 42 }
  }
}
```

| Feld | Pflicht | Regel |
|---|---|---|
| `v` | ja | Die Zahl `1`. |
| `updatedAt` | nein, empfohlen | Zeitpunkt der letzten Änderung, siehe „Zeitpunkte“. |
| `xp` | nein | Ganze Zahl ≥ 0. Ein ungültiger Wert wird ignoriert, die Datei bleibt gültig. |
| `level` | nein | Ganze Zahl ≥ 0. Ein ungültiger Wert wird ignoriert, die Datei bleibt gültig. |
| `levelTitle` | nein | Text nach „Texte“. Wenn vorhanden, muss er gültig sein. `null` ist ein Fehler. |
| `achievements` | nein | Liste mit höchstens 200 Erfolgen. |
| `achievements[].id` | ja | 1 bis 40 Zeichen aus `a–z`, `0–9` und `_`. Jede `id` nur einmal. |
| `achievements[].title` | ja | Text nach „Texte“. |
| `achievements[].unlockedAt` | nein | Zeitpunkt der Freischaltung. Fehlt er oder ist er `null`, ist der Erfolg noch gesperrt. Höchstens 5 Minuten in der Zukunft. |
| `stats` | nein | Objekt mit höchstens 10 Werten. |
| `stats.<schlüssel>` | – | Schlüssel 1 bis 40 Zeichen aus `A–Z`, `a–z`, `0–9` und `_`. |
| `stats.<schlüssel>.label` | ja | Text nach „Texte“. |
| `stats.<schlüssel>.value` | ja | Ganze Zahl. |

Weitere Regeln:

- Die ganze Datei ist höchstens 64 KiB groß (UTF-8).
- Unbekannte Felder ignoriert die App. Neue Felder in v1 sind also möglich, die App zeigt sie aber nicht an.

### Texte

Ein Text ist ein Objekt `{ "de": "…", "en": "…" }`.

- `de` ist Pflicht, nicht leer und höchstens 60 Zeichen lang.
- `en` ist freiwillig und höchstens 60 Zeichen lang. Fehlt `en`, zeigt die App den deutschen Text.
  Ein leeres `en` zeigt die App als leeren Text, also lieber weglassen.

### Zeitpunkte

Ein Zeitpunkt ist ein Text in UTC mit `Z` am Ende, zum Beispiel `"2026-12-22T14:05:00Z"`.
In JavaScript liefert `new Date().toISOString()` genau dieses Format.

## Empfehlungen für Spiele

- Den Fortschritt im eigenen Speicher des Spiels halten. `truegames.progress` ist nur eine Kopie für die App.
- Die Datei bei jeder Änderung ganz neu schreiben, nicht stückweise.
- Alle Erfolge von Anfang an in die Liste schreiben, gesperrte mit `"unlockedAt": null`.
  So zeigt die App „3 von 12“.
- Eine `id` nie umbenennen. Sonst zählt die App den Erfolg als neu.
- Fortschritt eines Spiels ohne Wiederkehr nicht erfinden. Lieber wenige ehrliche Werte.
- Den Speicherzugriff in `try … catch` setzen. In privaten Fenstern kann `localStorage` fehlen.

```js
function writeTrueGamesProgress(p) {
  try {
    localStorage.setItem('truegames.progress', JSON.stringify({ v: 1, updatedAt: new Date().toISOString(), ...p }));
  } catch { /* kein Speicher, kein Problem */ }
}
```

## Prüfen

```sh
npm run check-progress -- fortschritt.json
```

Den Inhalt bekommt man im Browser mit `copy(localStorage.getItem('truegames.progress'))` in der
Konsole der Entwicklerwerkzeuge. Das Skript meldet Fehler, bei denen die App die Datei ignoriert,
und Warnungen für Werte, die die App verwirft. Es ist an zwei Stellen strenger als die App:
Zahlen müssen JSON-Zahlen sein, und `achievements` und `stats` müssen den richtigen Typ haben.

Für Editoren und eigene Prüfungen gibt es das JSON-Schema
[`schema/progress.v1.schema.json`](../schema/progress.v1.schema.json) (Draft 2020-12). Es kann
nicht alles prüfen: Größe, doppelte `id` und Zeitpunkte in der Zukunft prüft nur das Skript.

`truegamesProgress: true` im Katalog-Eintrag nur setzen, wenn eine echte Datei aus dem Spiel
diese Prüfung besteht.
