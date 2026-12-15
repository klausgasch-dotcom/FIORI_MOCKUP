# Bauregeln für Agenten-Mock-ups

## Technik
- Reines HTML/CSS/JS, kein Build, keine externen Bibliotheken oder CDNs. Muss per Doppelklick
  (file://) und auf GitHub Pages laufen: also nur relative Pfade, kein `fetch` auf lokale Dateien
  (Daten direkt als JS-Array in die Seite schreiben).
- Einbindung wie in `apps/_vorlage/index.html`:
  `../../config/launchpad.config.js`, `../../assets/js/icons.js`, `../../assets/js/shell.js`,
  danach `FLP.initShell({ root: "../../", appTitle: "<Titel>" })`.
- Nur vorhandene Bausteine aus `assets/css/fiori.css` verwenden; neue Klassen nur, wenn wirklich
  nötig, dann generisch in `fiori.css` ergänzen (nicht inline in der App duplizieren).
- Den `<head>` (Stylesheet- und Favicon-Links) aus `apps/_vorlage/index.html` übernehmen.
- Icons nur aus `assets/js/icons.js` (`FLP.icon(name)`). Fehlt eins, aus `lucide-static` (npm,
  ISC-Lizenz) ergänzen.
- Keine SAP-Logos, keine Schrift „72“, keine SAP-Icon-Font, keine Produktnamen wie „Joule“ in der Oberfläche.

## Verfügbare Bausteine
| Baustein | Klassen / API |
| --- | --- |
| Seitenkopf | `.dynpage__header`, `.dynpage__titlebar`, `.dynpage__title`, `.dynpage__actions`, `.kv-row`/`.kv` (Kennzahlen) |
| Filter | `.filterbar`, `.field`, `.input`, `.select` |
| Karten | `.card`, `.card__header`, `.card__title`, `.card__body`, Layout `.grid-2` |
| Tabelle | `.table-wrap`, `.table`, `.num`, `.table__sub`, `tr.selected` |
| Status | `.status--good/critical/error/info`, `.tag--…`, `.tag--ai` |
| Hinweise | `.strip--info/critical/ai` |
| Konfidenz | `.meter`, `.meter__bar`, `.meter__fill` |
| Ablaufprotokoll | `.timeline`, `.timeline__step--done/running/wait/error` |
| Buttons | `.btn`, `.btn--emph`, `.btn--ai`, `.btn--accept`, `.btn--reject`, `.btn--ghost` |
| Dialog / Toast | `FLP.dialog({ title, html, buttons })`, `FLP.toast(text)` |
| AI-Assistent | `FLP.assistant.setSuggestions([...])`, `setResponder(frage => antwort \| null)`, `open()`, `ask(text)` |
| Leerer Zustand | `.illustrated` |

## Gestaltung eines Agenten-Mock-ups
- **Kennzahlen im Kopf**, die zum KPI aus dem Intent passen.
- **Eine klare Hauptaktion** als `.btn--ai` (z. B. „Agent starten“), die simuliert läuft
  (Toast, ggf. Timeline-Schritte nacheinander auf `done` setzen).
- **AI-Ergebnisse immer kennzeichnen**: Sparkle-Icon, `.strip--ai`, Konfidenz, Hinweis
  „AI-generiert, bitte prüfen“.
- **Begründung zeigen**: woraus der Agent seinen Vorschlag ableitet (Abgleich, Quelle, Regel).
- **Human in the loop** entsprechend Autonomiegrad: Übernehmen / Ablehnen (mit Feedback-Dialog) /
  Anpassen. Bei „selbstständig“: Protokoll der ausgeführten Aktionen mit Rückgängig.
- **Problemfall** aus den Beispieldaten sichtbar machen (Abweichung, fehlende Daten, niedrige Konfidenz).
- **Assistent mit App-Kontext**: 2–4 Vorschläge, Antworten aus den Beispieldaten berechnet,
  bei unbekannten Fragen `null` zurückgeben (Standardantwort).
- Texte fachlich und konkret, keine Lorem-ipsum-Platzhalter. Beträge/Datumswerte deutsch formatiert
  (`toLocaleString("de-DE")`).
- Oben im HTML ein Kommentar: Zweck des Mock-ups und Verweis auf `AGENT.md`.
