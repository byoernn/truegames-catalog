# Dokumentation

Stand: 23.12.2026

| Datei | Inhalt |
| --- | --- |
| [architektur.md](architektur.md) | Architektur des Katalogs nach arc42 |
| [client.md](client.md) | Wie die App Katalog und Config prüft |
| [progress.md](progress.md) | Format `truegames.progress` v1 |
| [permissions/README.md](permissions/README.md) | Vorlage für Erlaubnisse fremder Spiele |
| [schreibregeln.md](schreibregeln.md) | Verweis auf die gemeinsamen Schreibregeln |
| [../CONTRIBUTING.md](../CONTRIBUTING.md) | Kuratierungs-Liste für jeden Eintrag |

## Offene Punkte

- [ ] Kuratierungs-Durchgang aller Spiele durch den Inhaber bestätigen (`iapCheckedAt`).
- [ ] Startkatalog ausbauen: Ziel laut Konzept mindestens 20 Titel, davon mindestens 10 offline startbar.
- [ ] Driftholm aufnehmen, sobald die Driftholm-Session die Fertigmeldung schickt.
- [ ] Entscheidung des Inhabers: Darf der Katalog auch Spiele mit USK 16 oder 18 aufnehmen?
- [ ] Cover von Querschläger ist ein Platzhalter (prüfen).
- [ ] Stack & Siege lädt Schriften von Google Fonts (prüfen).
- [ ] Eigener Domainname, Entscheidung des Inhabers. Bis dahin liegen die Spiele unter `*.byoernn.workers.dev`.
- [x] Alle eigenen Spiele haben eine eigene Origin unter `workers.dev` (22.12.2026, PR #4).
