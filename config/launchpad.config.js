/*
 * ============================================================
 *  LAUNCHPAD-KONFIGURATION
 * ============================================================
 *  Hier wird alles angepasst, was im Workshop variieren soll:
 *    - welcher Kunde das System betreibt (Name, Logo, Farbe)
 *    - Systemdaten (System-ID, Mandant, Umgebung)
 *    - Benutzer
 *    - Bereiche (Spaces), Abschnitte und Kacheln
 *
 *  Mehrere Kundenprofile sind möglich. Aktives Profil:
 *    1. URL-Parameter  ?kunde=<id>   (z. B. index.html?kunde=nordstrom)
 *    2. zuletzt gewählt (im Benutzermenü "Kunde wechseln")
 *    3. sonst "activeCustomer" unten
 *
 *  Kachel-Felder:
 *    id          eindeutige ID (wird auch für Platzhalter-Apps genutzt)
 *    title       Titel der Kachel
 *    subtitle    Untertitel (optional)
 *    icon        Icon-Name (siehe assets/js/icons.js)
 *    size        "1x1" (Standard) oder "2x1" (breite Kachel)
 *    kpi         optional { value, unit, state: "good"|"critical"|"error"|"neutral", trend: "up"|"down" }
 *    info        Fußzeilentext (optional)
 *    status      "idee" | "mockup" | "mvp" | "live"  -> farbiger Reifegrad-Hinweis
 *    ai          true = Kachel wird als AI-Use-Case markiert
 *    url         Ziel-App. Ohne url öffnet sich eine Platzhalter-Seite
 *                mit Titel und Beschreibung der Kachel.
 *    description Kurzbeschreibung (erscheint auf der Platzhalter-Seite)
 *
 *  Inhaltsseiten (Light-Editor) je Kunde, Schlüssel = Kachel-ID:
 *    pages: { "<kachel-id>": { html: "<h1>…</h1>…", updated: "2026-12-18T…" } }
 *    Werden im Browser erstellt und per "Exportieren" hierher übernommen.
 * ============================================================
 */
window.FLP_CONFIG = {
  activeCustomer: "musterwerke",

  /* Team-Speicher (Supabase): gemeinsamer Stand für alle. Der Schlüssel ist ein
     öffentlicher "publishable key"; Schreibrechte regeln die Zugriffsregeln in
     Supabase (nur freigegebene E-Mail-Adressen, siehe supabase/README.md).
     Entfernen, um nur im Browser zu speichern. */
  teamStorage: {
    url: "https://lrfpotdqfqefkmmzmzfe.supabase.co",
    key: "sb_publishable_LjIMJrF8oe0K5dOHlxPRpA_pYGu6Jkw"
  },

  customers: {
    /* ---------------------------------------------------------- */
    musterwerke: {
      name: "Musterwerke AG",
      logoText: "MW",          // Kürzel, wenn kein Logo-Bild vorhanden ist
      logoUrl: "",             // z. B. "assets/logos/musterwerke.svg"
      brandColor: "#0a6ed1",   // Farbe des Logo-Kürzels
      system: { id: "S4P", client: "100", environment: "Produktiv" },
      user: { name: "Maria Beispiel", initials: "MB", role: "Leiterin Kreditorenbuchhaltung" },
      assistant: {
        name: "AI Assistent",
        greeting: "Hallo! Ich bin Ihr AI Assistent. Fragen Sie mich z. B. nach offenen Rechnungen, Lieferterminen oder Kennzahlen."
      },
      spaces: [
        {
          id: "start",
          title: "Mein Startbereich",
          sections: [
            {
              title: "AI Use Cases",
              tiles: [
                { id: "ai-rechnung", title: "Eingangsrechnungen prüfen", subtitle: "AI-gestützte Rechnungsprüfung", icon: "scan-text",
                  kpi: { value: "37", unit: "offen", state: "critical" }, info: "12 mit Abweichung", status: "mvp", ai: true,
                  url: "apps/rechnungspruefung/index.html" },
                { id: "ai-bestellvorschlag", title: "Bestellvorschläge", subtitle: "Bedarfsprognose mit AI", icon: "brain-circuit",
                  status: "mockup", ai: true,
                  description: "AI prognostiziert Materialbedarfe auf Basis von Historie, Saisonalität und offenen Aufträgen und schlägt Bestellungen vor." },
                { id: "ai-lieferant", title: "Lieferantenrisiko", subtitle: "Frühwarnsystem", icon: "shield-check",
                  kpi: { value: "4", unit: "kritisch", state: "error" }, status: "idee", ai: true,
                  description: "Bewertung von Lieferanten anhand von Liefertreue, Nachrichtenlage und Finanzkennzahlen." },
                { id: "ai-mail", title: "E-Mail-Eingang klassifizieren", subtitle: "Anfragen automatisch zuordnen", icon: "mail",
                  info: "Pilot ab Q2", status: "idee", ai: true,
                  description: "Eingehende Kunden-E-Mails werden klassifiziert, mit Vorgängen verknüpft und mit Antwortentwürfen versehen." },
                { id: "ai-chat", title: "Unternehmenswissen fragen", subtitle: "Chat über Richtlinien & Handbücher", icon: "message-square",
                  size: "2x1", status: "mockup", ai: true,
                  description: "Ein Chat-Assistent beantwortet Fragen auf Basis interner Dokumente mit Quellenangabe." }
              ]
            },
            {
              title: "Finanzwesen",
              tiles: [
                { id: "fi-zahlungen", title: "Zahlungen verwalten", icon: "landmark", status: "live" },
                { id: "fi-kpi", title: "Days Payable Outstanding", subtitle: "Aktuelles Quartal", icon: "trending-up",
                  kpi: { value: "42,5", unit: "Tage", state: "good", trend: "down" }, status: "live" },
                { id: "fi-kreditoren", title: "Kreditorenstammdaten", icon: "users", status: "live" }
              ]
            },
            {
              title: "Logistik",
              tiles: [
                { id: "mm-bestellungen", title: "Bestellungen", subtitle: "Einkauf", icon: "package", kpi: { value: "128", unit: "", state: "neutral" }, status: "live" },
                { id: "mm-wareneingang", title: "Wareneingang buchen", icon: "truck", status: "live" },
                { id: "pp-fertigung", title: "Fertigungsaufträge", icon: "factory", status: "live" }
              ]
            }
          ]
        },
        {
          id: "analyse",
          title: "Analysen",
          sections: [
            {
              title: "Berichte",
              tiles: [
                { id: "an-ausgaben", title: "Ausgabenanalyse", icon: "chart-column", status: "live" },
                { id: "an-cockpit", title: "AI Insights Cockpit", subtitle: "Auffälligkeiten erkennen", icon: "sparkles", status: "idee", ai: true,
                  description: "Automatisch erkannte Anomalien und Trends über alle Module, erklärt in natürlicher Sprache." }
              ]
            }
          ]
        }
      ]
    },

    /* ---------------------------------------------------------- */
    nordstrom: {
      name: "Nordstrom Energie GmbH",
      logoText: "NE",
      logoUrl: "",
      brandColor: "#188918",
      system: { id: "QS1", client: "200", environment: "Qualitätssicherung" },
      user: { name: "Jonas Probe", initials: "JP", role: "Instandhaltungsplaner" },
      assistant: {
        name: "AI Assistent",
        greeting: "Guten Tag! Ich helfe bei Wartungsplanung, Störmeldungen und Ersatzteilen."
      },
      spaces: [
        {
          id: "start",
          title: "Instandhaltung",
          sections: [
            {
              title: "AI Use Cases",
              tiles: [
                { id: "ai-stoerung", title: "Störmeldung erfassen", subtitle: "Per Sprache & Foto", icon: "wrench", status: "mockup", ai: true,
                  description: "Techniker beschreiben Störungen per Sprache oder Foto; AI erzeugt eine strukturierte Meldung mit Schadenscode." },
                { id: "ai-wartung", title: "Vorausschauende Wartung", subtitle: "Ausfallwahrscheinlichkeit", icon: "gauge",
                  kpi: { value: "7", unit: "Anlagen", state: "critical" }, status: "idee", ai: true,
                  description: "Sensordaten und Wartungshistorie werden genutzt, um Ausfälle vorherzusagen." }
              ]
            },
            {
              title: "Standard",
              tiles: [
                { id: "pm-auftraege", title: "Instandhaltungsaufträge", icon: "clipboard-list", status: "live" },
                { id: "pm-material", title: "Ersatzteile", icon: "boxes", status: "live" }
              ]
            }
          ]
        }
      ]
    }
  }
};
