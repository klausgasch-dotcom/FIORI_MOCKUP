---
name: agent-anlegen
description: Legt einen neuen AI-Agenten bzw. AI-Use-Case als klickbares Mock-up im Fiori-Launchpad dieses Repos an. Führt zuerst ein strukturiertes Interview (Business Context, Intent, Beispieldaten, Interaktion, Guardrails), schreibt einen Agenten-Steckbrief und baut daraus App, Kachel und simulierte Daten. Verwenden, wenn jemand einen neuen Agenten, AI-Use-Case, ein Mock-up oder MVP für das Launchpad erstellen oder aus Workshop-Notizen ableiten möchte, auch bei "/agent-anlegen".
---

# Agent anlegen

Ziel: Aus einem kurzen, geführten Interview entsteht ein **Agenten-Steckbrief** und ein
**klickbares Mock-up** im Launchpad (eigene App + Kachel), einheitlich im Fiori-Look dieses Repos.
Das Ergebnis ist Diskussionsgrundlage für Workshops, kein produktiver Agent.

Sprache: Deutsch, Sie-Form nur wenn der Nutzer sie verwendet, sonst Du.

## Ablauf

### 0. Vorbereitung (still, ohne Rückfrage)

- `config/launchpad.config.js` lesen: vorhandene Kunden-IDs, Bereiche, Abschnitte, Kachel-IDs.
- `apps/rechnungspruefung/index.html` als Qualitäts- und Stilreferenz, `apps/_vorlage/index.html` als Ausgangspunkt ansehen.
- Wenn der Nutzer schon Material mitgebracht hat (Workshop-Notizen, Prozessbeschreibung, Dateien),
  zuerst daraus so viel wie möglich vorbefüllen und nur die Lücken erfragen.

### 1. Interview

Fragen **blockweise** stellen (ein Block pro Nachricht, max. 3–5 Fragen), nicht alles auf einmal.
Wo es feste Optionen gibt, `AskUserQuestion` nutzen. Antworten nach jedem Block in 2–3 Zeilen spiegeln.
Fehlt eine Antwort und ist sie nicht entscheidend: sinnvolle Annahme treffen, im Steckbrief
unter „Annahmen“ festhalten und weitermachen. Pflichtblöcke sind A, B und C.

**A. Business Context** (Pflicht)
1. Für welchen Kunden / welches Kundenprofil? (vorhandene IDs aus der Konfiguration anbieten oder neu)
2. Welcher Fachbereich und welcher Geschäftsprozess (z. B. Procure-to-Pay, Order-to-Cash, Instandhaltung)?
3. Wer nutzt den Agenten (Rolle), und wie läuft der Prozess heute? Wo ist der Schmerz
   (Zeitaufwand, Fehler, Medienbrüche, Volumen)?
4. Welche Geschäftsobjekte / Systeme sind beteiligt (z. B. Eingangsrechnung, Bestellung, Material, E-Mail, DMS)?

**B. Intent** (Pflicht)
1. Was soll der Agent erreichen? In einem Satz: „Der Agent hilft <Rolle>, <Ergebnis>, indem er <Vorgehen>.“
2. Auslöser: manuell durch Nutzer, ereignisgesteuert (z. B. neuer Beleg) oder zeitgesteuert?
3. Autonomiegrad: nur informieren · Vorschlag mit Freigabe durch Mensch · selbstständig mit Protokoll?
4. Was ist das Ergebnis / die Aktion (Vorschlag, Buchung, Entwurf, Klassifikation, Antwort …)?
5. Woran messen wir Erfolg (KPI, z. B. Durchlaufzeit, Automatisierungsquote, Fehlerquote)?

**C. Beispieldaten** (Pflicht)
1. Gibt es Beispieldaten? Datei (CSV, Excel, JSON, PDF, Screenshot) oder Beschreibung der Felder.
2. Falls nein: Felder und typische Fälle beschreiben lassen, inkl. **mindestens ein Problemfall**
   (Abweichung, fehlende Daten, Grenzfall) – sonst wirkt der Agent im Mock-up trivial.
3. **Datenschutz-Hinweis immer geben:** Das Repo ist öffentlich und wird auf GitHub Pages
   veröffentlicht. Echte Kundennamen, Personendaten, Preise oder Belege nur anonymisiert verwenden.
   Hochgeladene Echtdaten in realistische, aber fiktive Daten umwandeln (Struktur behalten,
   Inhalte ersetzen) und den Nutzer darauf hinweisen.

**D. Interaktion & Oberfläche** (optional, sonst Annahme)
1. Muster wählen lassen:
   - *Arbeitsliste + Detail* (List Report mit AI-Befund je Objekt, wie Rechnungsprüfung)
   - *Chat-zentriert* (Agent als Gesprächspartner, Ergebnisse als Karten im Verlauf)
   - *Agenten-Cockpit* (Läufe, Ablaufprotokoll/Timeline, Freigaben)
   - *Assistent im Formular* (Agent füllt Felder vor, Nutzer prüft)
2. Welche 3–5 Fragen würde ein Nutzer dem Agenten typischerweise stellen?

**E. Guardrails & Vertrauen** (optional, sonst Annahme)
1. Was darf der Agent ausdrücklich **nicht** (z. B. Zahlungen auslösen, Stammdaten ändern)?
2. Ab welcher Konfidenz / welchem Betrag ist eine menschliche Freigabe nötig?
3. Wie soll der Agent seine Entscheidung begründen (Quellen, Abgleich, Regel)?

**F. Tools & Datenzugriffe** (optional, sonst aus A/B ableiten)
- Welche Daten liest der Agent, welche schreibt er, welche Systeme/APIs wären es in echt
  (z. B. OData-Service, BAPI, E-Mail, Dokumentenablage)? Im Mock-up wird alles simuliert.

**G. Kachel** (optional, Vorschläge machen und bestätigen lassen)
- Titel, Untertitel, Icon (aus `assets/js/icons.js`), Kennzahl für die Kachel, Reifegrad
  (meist `mockup`), Ziel-Bereich und -Abschnitt (Standard: „AI Use Cases“).

Vor dem Bauen: Zusammenfassung zeigen (Steckbrief-Kurzform) und **einmal bestätigen lassen**.

### 2. Steckbrief schreiben

`apps/<id>/AGENT.md` nach der Vorlage `references/steckbrief-vorlage.md` anlegen.
`<id>`: kurz, kleingeschrieben, mit Bindestrichen, eindeutig (z. B. `lieferantenrisiko`).
Offene Punkte und Annahmen ausdrücklich auflisten – sie sind die Agenda für den nächsten Workshop.

### 3. Mock-up bauen

1. `apps/_vorlage` nach `apps/<id>` kopieren und ausbauen. Regeln siehe `references/bauregeln.md`.
2. Kachel in `config/launchpad.config.js` beim gewählten Kunden eintragen
   (`ai: true`, `status`, `description`, `url: "apps/<id>/index.html"`).
   Existiert bereits eine Platzhalter-Kachel für diesen Use Case: diese ergänzen statt neu anlegen.
3. `KNOWN_APPS` in `assets/js/launchpad.js` um `apps/<id>/index.html` ergänzen
   (damit die App im Kachel-Editor vorgeschlagen wird).

### 4. Prüfen

Mit Playwright (vorinstalliert, `require('playwright')`):
- `index.html?kunde=<kunde>` laden: Kachel sichtbar, Klick öffnet die App.
- In der App: Hauptaktion ausführen, Objekt auswählen, AI-Assistent mit einer der
  Beispielfragen befragen. Keine Konsolenfehler (`pageerror`, `console.error`).
- Screenshot der App (deviceScaleFactor 2) ansehen und dem Nutzer zeigen.

### 5. Abschluss

- Commit auf den aktuellen Arbeitsbranch und pushen (GitHub Pages aktualisiert sich automatisch).
- Dem Nutzer kurz berichten: Link zur App
  `https://klausgasch-dotcom.github.io/FIORI_MOCKUP/apps/<id>/index.html`,
  was simuliert ist, Annahmen, offene Punkte aus dem Steckbrief.
