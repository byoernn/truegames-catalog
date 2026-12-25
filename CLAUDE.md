# Hinweise für Claude

- Offene Punkte: `docs/README.md`.
- Ein neuer Eintrag muss die Liste in `CONTRIBUTING.md` erfüllen. `npm test` und `npm run validate` müssen vor jedem Commit fehlerfrei laufen.
- Committen, pushen und mergen nur auf ausdrückliche Anweisung des Inhabers. Ein Push auf `main` veröffentlicht den Katalog sofort.
- Private Schlüssel nie erzeugen, anfassen oder ins Repo legen. In `keys/` liegen nur öffentliche Schlüssel.
- Wenn sich Regeln für die App ändern (`docs/client.md`, Schemas), muss die TrueGames-App sie gleich umsetzen. Testvektoren neu erzeugen mit `node test/fixtures/generate.mjs`.
