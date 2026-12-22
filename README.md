# Fiori-Mock-up-Launchpad für AI Use Cases

Klickbare Oberfläche im Stil eines Fiori-Launchpads (Horizon-Optik) als Startpunkt für
Mock-ups und MVPs von AI-Use-Cases, z. B. für Workshops.
Reines HTML/CSS/JavaScript: kein Build, keine Installation, keine Internetverbindung nötig.

![Launchpad](docs/launchpad.png)

## Starten

**Online:** https://klausgasch-dotcom.github.io/FIORI_MOCKUP/ (wird bei jedem Push automatisch aktualisiert)

Lokal: `index.html` im Browser öffnen (Doppelklick genügt). Optional mit lokalem Server:

```bash
python3 -m http.server 8080
```

Danach http://localhost:8080 aufrufen.

## Anpassen

Alles Workshop-Relevante steht in **`config/launchpad.config.js`**:

| Was | Wo |
| --- | --- |
| Kunde (Name, Logo-Kürzel oder Logo-Bild, Farbe) | `customers.<id>.name / logoText / logoUrl / brandColor` |
| System-ID, Mandant, Umgebung | `customers.<id>.system` |
| Benutzer | `customers.<id>.user` |
| Bereiche (Tabs), Abschnitte, Kacheln | `customers.<id>.spaces[].sections[].tiles[]` |
| Begrüßung des AI-Assistenten | `customers.<id>.assistant` |

### Direkt im Browser bearbeiten

Auf der Startseite oben rechts **Bearbeiten** wählen. Im Bearbeitungsmodus lassen sich:

- Kacheln hinzufügen, bearbeiten (Titel, Untertitel, Icon, Kennzahl, Reifegrad, AI-Kennzeichnung,
  Ziel-App, Beschreibung …), duplizieren, ausblenden und löschen – mit Live-Vorschau
- Kacheln per Drag & Drop sortieren und zwischen Abschnitten verschieben
- Abschnitte und Bereiche anlegen, umbenennen, sortieren und löschen
- Kunde, System, Benutzer und AI-Assistent anpassen (**Kunde & System**) oder einen neuen Kunden anlegen

Änderungen werden pro Kunde im Browser (localStorage) gespeichert und gelten nur dort.
Damit sie dauerhaft und für alle gelten: **Exportieren** lädt eine fertige
`launchpad.config.js` herunter, die die Datei im Ordner `config/` ersetzt.
**Importieren** liest eine solche Datei wieder ein (z. B. um einen Workshop-Stand weiterzugeben),
**Zurücksetzen** verwirft die Browser-Änderungen.

![Bearbeitungsmodus](docs/bearbeiten.png)

### Speicherort: Team-Speicher oder nur dieser Browser

Oben in der Kopfleiste zeigt ein Symbol, wohin gespeichert wird:

- **Team** (Supabase): für alle sichtbar, die das Launchpad öffnen. Lesen geht ohne Anmeldung;
  zum Bearbeiten meldet man sich per E-Mail-Link an. Schreiben dürfen nur freigegebene Adressen.
  Bilder werden hochgeladen statt im Browser gespeichert. Ändern zwei Personen gleichzeitig
  dasselbe, fragt das Launchpad, welche Version gelten soll.
- **Nur dieser Browser**: privater Entwurf. Über das Menü **Entwurf veröffentlichen** lässt er
  sich später in den Team-Speicher übernehmen.

Beim ersten Speichern wird gefragt, welcher Ort gelten soll; danach jederzeit über das Symbol
wechselbar. Wer im Team ist, verwaltet das Team selbst: Speicher-Symbol → **Team verwalten**
(E-Mail hinzufügen, einladen, entfernen). Einrichtung und Sicherung: [`supabase/README.md`](supabase/README.md).

### Eigene Inhaltsseiten (Light-Editor)

Kacheln ohne Ziel-App öffnen eine Inhaltsseite. Solange sie leer ist, erscheint der Platzhalter
mit **Seite gestalten**; danach wird der Inhalt angezeigt und lässt sich über **Bearbeiten** ändern.
Alternativ im Kachel-Dialog: **Inhaltsseite gestalten**.

- Text, Überschriften, Listen, Links, Tabellen, Hinweisboxen und Trennlinien
- **Copy & Paste** aus Word, PowerPoint, Webseiten; Screenshots direkt mit Strg+V; Bilder per Drag & Drop
- Bilder werden automatisch verkleinert (max. 1600 px) und lassen sich auf klein/mittel/groß stellen
- Eingefügte Inhalte werden bereinigt (keine Skripte, keine fremden Formatierungen)

Die Seiten werden wie die Kacheln im gewählten Speicherort abgelegt und mit **Exportieren** in die
`launchpad.config.js` übernommen. Im Modus „Nur dieser Browser“ fasst der Speicher nur einige MB.

![Light-Editor](docs/editor.png)

### Kundenprofile

Mehrere Kundenprofile sind möglich. Wechseln über das Benutzermenü (Avatar oben rechts)
oder per URL: `index.html?kunde=nordstrom`.

Kachel-Optionen: Titel, Untertitel, Icon, breite Kachel (`size: "2x1"`), KPI-Wert mit
Farbe/Trend, Fußzeile, Reifegrad (`idee`, `mockup`, `mvp`, `live`) und AI-Kennzeichnung.
Kacheln ohne `url` öffnen automatisch eine Platzhalter-Seite mit der `description`.

Verfügbare Icons: `assets/js/icons.js` (Auszug aus [Lucide](https://lucide.dev), ISC-Lizenz).

## Neuen Agenten mit Claude Code anlegen

Im Repo liegt der Skill **`/agent-anlegen`** (`.claude/skills/agent-anlegen`). Er führt ein kurzes
Interview (Business Context, Intent, Beispieldaten, Interaktion, Guardrails), schreibt einen
Agenten-Steckbrief (`apps/<id>/AGENT.md`) und baut daraus App und Kachel. Workshop-Notizen
oder Beispieldateien können direkt mitgegeben werden.

## Neuen AI-Use-Case von Hand anlegen

1. `apps/_vorlage` nach `apps/<mein-use-case>` kopieren.
2. In der Konfiguration bei der Kachel `url: "apps/<mein-use-case>/index.html"` setzen.
3. Seite ausgestalten. Bausteine: Dynamic Page, Karten, Tabelle, Filterleiste,
   Message Strip, Tags, Buttons, `FLP.dialog`, `FLP.toast` und der AI-Assistent
   (`FLP.assistant.setResponder`, `setSuggestions`) mit eigenen, simulierten Antworten.

Vollständiges Beispiel: `apps/rechnungspruefung` (AI-gestützte Rechnungsprüfung mit
Konfidenz, Befund, Empfehlung, Übernehmen/Ablehnen mit Feedback).

![Rechnungsprüfung](docs/rechnungspruefung.png)

## Struktur

```
index.html                     Launchpad
config/launchpad.config.js     Kunden, Systeme, Kacheln
assets/css/fiori.css           Theme (Horizon-ähnlich)
assets/js/shell.js             Shell Bar, Benutzermenü, AI-Assistent, Dialog, Toast, Speicherung
assets/js/launchpad.js         Launchpad-Darstellung und Bearbeitungsmodus
assets/js/editor.js            Light-Editor für Inhaltsseiten
assets/js/team.js              Team-Speicher (Supabase): Laden, Speichern, Anmeldung
assets/vendor/                 supabase-js (MIT-Lizenz)
supabase/                      Datenbankschema und Anleitung Team-Speicher
assets/js/icons.js             Icons
assets/img/                    Favicon (SVG, PNG, Apple-Touch-Icon)
apps/_vorlage/                 Vorlage für neue Use Cases
apps/platzhalter/              Inhaltsseite / Platzhalter für Kacheln ohne App
apps/rechnungspruefung/        Beispiel-Use-Case
.claude/skills/agent-anlegen/  Skill zum Anlegen neuer Agenten
```

## Hinweis

Eigene Nachbildung des Look & Feel. Es werden keine SAP-Assets (Logos, Schrift „72",
SAP-Icon-Font) verwendet; alle Daten und AI-Antworten sind simuliert.
