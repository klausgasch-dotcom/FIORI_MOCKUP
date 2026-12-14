# Fiori-Mock-up-Launchpad für AI Use Cases

Klickbare Oberfläche im Stil eines Fiori-Launchpads (Horizon-Optik) als Startpunkt für
Mock-ups und MVPs von AI-Use-Cases, z. B. für Workshops.
Reines HTML/CSS/JavaScript: kein Build, keine Installation, keine Internetverbindung nötig.

![Launchpad](docs/launchpad.png)

## Starten

`index.html` im Browser öffnen (Doppelklick genügt). Optional mit lokalem Server:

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

Mehrere Kundenprofile sind möglich. Wechseln über das Benutzermenü (Avatar oben rechts)
oder per URL: `index.html?kunde=nordstrom`.

Kachel-Optionen: Titel, Untertitel, Icon, breite Kachel (`size: "2x1"`), KPI-Wert mit
Farbe/Trend, Fußzeile, Reifegrad (`idee`, `mockup`, `mvp`, `live`) und AI-Kennzeichnung.
Kacheln ohne `url` öffnen automatisch eine Platzhalter-Seite mit der `description`.

Verfügbare Icons: `assets/js/icons.js` (Auszug aus [Lucide](https://lucide.dev), ISC-Lizenz).

## Neuen AI-Use-Case anlegen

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
assets/js/shell.js             Shell Bar, Benutzermenü, AI-Assistent, Dialog, Toast
assets/js/icons.js             Icons
apps/_vorlage/                 Vorlage für neue Use Cases
apps/platzhalter/              Platzhalter für Kacheln ohne App
apps/rechnungspruefung/        Beispiel-Use-Case
```

## Hinweis

Eigene Nachbildung des Look & Feel. Es werden keine SAP-Assets (Logos, Schrift „72",
SAP-Icon-Font) verwendet; alle Daten und AI-Antworten sind simuliert.
