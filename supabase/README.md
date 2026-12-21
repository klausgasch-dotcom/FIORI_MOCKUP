# Team-Speicher (Supabase)

Gemeinsamer Speicher für Kacheln, Kundenprofile und Inhaltsseiten. Eingerichtet im
Supabase-Projekt, dessen URL und öffentlicher Schlüssel in `config/launchpad.config.js`
unter `teamStorage` stehen. Schema: [`flp_team_storage.sql`](flp_team_storage.sql).

| Objekt | Inhalt |
| --- | --- |
| `flp_customers` | Kundenprofil (Kacheln, Bereiche, Kunde & System) als JSON, mit Versionsnummer |
| `flp_pages` | Inhaltsseiten je Kunde und Kachel (HTML) |
| `flp_editors` | Freigegebene E-Mail-Adressen (dürfen schreiben) |
| Bucket `flp-images` | Bilder der Inhaltsseiten (öffentlich lesbar) |

**Rechte:** Lesen darf jeder, der die Seite öffnet. Schreiben nur angemeldete Personen, deren
E-Mail in `flp_editors` steht. Gleichzeitige Änderungen werden über die Versionsnummer erkannt.

## Bearbeiter freigeben / entfernen

Im Supabase-Dashboard → SQL Editor:

```sql
insert into public.flp_editors(email) values ('vorname.nachname@firma.de');
delete from public.flp_editors where email = 'vorname.nachname@firma.de';
select * from public.flp_editors;
```

## Einmalige Einstellung für die Anmeldung

Die Anmeldung läuft per E-Mail-Link. Damit der Link zurück zum Launchpad führt, im Dashboard unter
**Authentication → URL Configuration → Redirect URLs** eintragen:

```
https://klausgasch-dotcom.github.io/FIORI_MOCKUP/**
```

Optional: In **Authentication → Emails → Magic Link** `{{ .Token }}` in die Vorlage aufnehmen.
Dann enthält die E-Mail zusätzlich einen Code, der sich im Anmeldedialog eingeben lässt
(nützlich, wenn der Link in einem anderen Browser geöffnet wird).

## Daten sichern oder zurücksetzen

Der Stand lässt sich jederzeit im Launchpad über **Bearbeiten → Exportieren** als
`launchpad.config.js` sichern. Alles löschen:

```sql
delete from public.flp_pages; delete from public.flp_customers;
```
