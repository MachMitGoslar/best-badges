# Vergabe von Abzeichen

Wie eine Person ein Abzeichen bekommt und was der Server dabei prüft. Für Entwickler; Stand: Migration 012.

## Überblick

| Weg | Wer löst aus | Endpunkt | Prüfung im Code |
|---|---|---|---|
| **Code** (Station, Veranstaltung, Kasse, Gutschein) | Person scannt QR oder öffnet Link | `POST /api/v1/redemptions` | `RedemptionService.redeem` |
| **Ort** (Vorlage `place`) | Person checkt per Standort ein | `POST /api/v1/places/{id}/checkins` | `RedemptionService.checkIn` |
| **Direktvergabe** | Externes System mit API-Schlüssel | `POST /api/v1/integrations/awards` | `RedemptionService.directAward` |
| **Plattform-Regel** | Server, automatisch | – | `RedemptionService.applyRules`, `services/rules.ts` |
| **Kombination** | Server, wenn genug Teile verdient sind | – | `services/collections.ts` |

Code und Ort laufen durch dieselbe Prüfung (`check` → `complete` in `apps/api/src/services/redemptions.ts`). Reihenfolge:

1. Abzeichen veröffentlicht und kein Veto
2. Zeitfenster des Abzeichens (`not_started`, `ended`)
3. Code aktiv, `valid_from`/`valid_until`, `max_total`
4. Feste Zeiten des Codes (`closed`)
5. Grenzen pro Person (`per_user_limit`, Wartezeit)
6. Nur bei Orten: Standortprüfung (siehe unten)
7. Fortschritt erhöhen, Stufe berechnen, Kombinationen und Plattform-Regeln nachziehen

Jeder Versuch landet in `redemptions` (auch Fehlschläge, mit `status`).

## Orte

Ein Ort ist ein Code mit `template = 'place'`, Name (`place_name`), Mittelpunkt und Radius 30–2000 m (Migration 008). Sein Token wird nie veröffentlicht; eingecheckt wird nur über die ID.

Beim Check-in prüft der Server:

- **Simulierter Standort:** Meldet das Gerät `mocked: true`, wird abgelehnt (`implausible`). Ausnahme siehe `PLACE_ALLOW_MOCKED`.
- **Genauigkeit:** höchstens 150 m (`inaccurate`).
- **Entfernung:** innerhalb Radius + Ungenauigkeit, die Ungenauigkeit zählt höchstens 50 m (`out_of_range`).
- **Reisegeschwindigkeit:** Verglichen wird mit dem Mittelpunkt des letzten erfolgreich besuchten Ortes. Schneller als ~250 km/h gilt als unplausibel (`implausible`).

Der Standort der Person wird nicht gespeichert.

`GET /api/v1/places?bbox=minLng,minLat,maxLng,maxLat` liefert höchstens 500 Orte. Orte außerhalb des Zeitfensters ihres Abzeichens fehlen. Mit Anmeldung zeigt `done`, ob Limit oder Wartezeit greift. Die App meldet die nächsten 18 offenen Orte als Geofence beim iPhone an (`apps/app/src/placeHints.ts`).

### PLACE_ALLOW_MOCKED (nur Entwicklung)

Der iOS-Simulator meldet jeden Standort als simuliert (`expo-location` liest `isSimulatedBySoftware`, auch auf echten iPhones). Ohne Schalter klappt im Simulator also kein Check-in.

In `.env` der API:

```bash
PLACE_ALLOW_MOCKED=true
```

Dann ignoriert der Server nur das Merkmal `mocked`; Genauigkeit, Entfernung und Geschwindigkeit prüft er weiter. Standard ist `false`. Mit `NODE_ENV=production` bricht die API beim Start mit einem Konfigurationsfehler ab, wenn der Schalter gesetzt ist. Die Docker-Images setzen immer `NODE_ENV=production`, also auch auf der Testumgebung – der Schalter wirkt nur lokal. Den Standort im Simulator stellt man unter *Features → Location* ein.

## POI

POI kommen aus dem HSP (Geschäfte, Filialen, Orte einer Organisation, Migration 011).

- Die API holt die POI mit dem Token eines Mitglieds, wenn die Verwaltung sie abruft (`GET /api/v1/orgs/{orgId}/pois`). Die Tabelle `pois` ist eine Kopie für die öffentliche Anzeige; die App fragt das HSP nie selbst.
- Fällt das HSP aus, gilt die Kopie. Im HSP verschwundene POI werden als entfernt markiert (`removed_at`), nicht gelöscht.
- Öffnungszeiten werden in feste Zeiten umgerechnet. Achtung: Das HSP zählt Wochentage wie .NET (0 = Sonntag), die API nach ISO (1 = Montag).
- Ein **Abzeichen** gehört der ganzen Organisation oder genau einem ihrer POI (`poi_id`). Die Zuordnung lässt sich jederzeit ändern.
- Ein **Code oder Ort** kann an einem POI hängen. Ein Ort ohne eigene Angaben übernimmt Standort (Radius 60 m) und Namen des POI. Feste Zeiten lassen sich aus den Öffnungszeiten übernehmen.
- Öffentlich: `GET /api/v1/pois` liefert POI mit ihren gerade verfügbaren Abzeichen (für die Karte).

Lokal haben im Mock-HSP Walderlebnispfad, Stadtmuseum und die Haupt-Admin-Organisation POI (`dev/mock-hsp/data/hsp.json`, Schlüssel `pointsOfInterest` und `openingHours`).

## Zeitgebundene Abzeichen

Zwei unabhängige Mechanismen (Migration 010):

**Zeitfenster am Abzeichen** („Limited Edition“, `available_from`/`available_until`)
- Gilt für alle Wege: Code, Ort, Direktvergabe und Plattform-Regel.
- Auch nach dem Veröffentlichen änderbar, etwa um eine Aktion zu verlängern.
- Wer das Abzeichen hat, behält es.
- Meldungen nennen das Datum, z. B. „Dieses Abzeichen gibt es erst ab dem 1.12.2026.“ Die App zeigt „ab …“, einen Countdown oder „nicht mehr erhältlich“.

**Feste Zeiten an Codes und Orten** (`codes.schedule`)
- Format: `[{"days":[1..7],"from":"HH:MM","to":"HH:MM"}]`, 1 = Montag, Zeitzone Europe/Berlin, höchstens 14 Zeitfenster.
- Endet ein Fenster vor seinem Beginn, geht es über Mitternacht und gehört zum Starttag („Fr 22:00–02:00“ gilt bis Samstag 2 Uhr).
- Außerhalb meldet die API z. B. „Das geht nur zu bestimmten Zeiten: Sa 07:00–13:00.“ Orte liefern zusätzlich `scheduleText` und `openNow`.
- Logik: `apps/api/src/services/schedule.ts`.

## Plattform-Regeln

Nur die Haupt-Admin-Organisation (`ADMIN_ORG_ID`) darf einem Abzeichen eine Regel geben (`achievements.auto_rule`, Migration 009). Kombinationen sind ausgeschlossen. Regel und „Was zählt?“ sind nach dem Veröffentlichen fest.

| `auto_rule` | Verwaltung | Kennzahl |
|---|---|---|
| `active_days` | App genutzt | Tage mit geöffneter App (Kalendertage in Goslar, Tabelle `user_activity_days`) |
| `awards_count` | Abzeichen gesammelt | verschiedene verdiente Abzeichen |
| `orgs_count` | Vielseitig | Organisationen, von denen man Abzeichen hat |
| `places_count` | Unterwegs | verschiedene Orte mit erfolgreichem Check-in |
| `collections_count` | Kombiniert | geschaffte Kombinationen |

Plattform-Abzeichen zählen selbst nie mit, sonst würde sich „Sammle dein erstes Abzeichen“ selbst auslösen. Gezählt wird ein Abzeichen ab Stufe 1.

**Fortschritt** ist der aktuelle Wert der Kennzahl, nicht eine Summe. Er sinkt nie. Die Stufen des Abzeichens sind die Schwellen.

**Wann wird geprüft?**
- Wenn jemand ein normales Abzeichen zum ersten Mal verdient: `awards_count`, `orgs_count`, `collections_count`.
- Nach einem Check-in an einem Ort: `places_count`.
- Beim ersten Öffnen der App am Tag (`POST /api/v1/users/me/activity`, nur das Datum): alle Regeln. So bekommen auch Personen, die schon vorher gesammelt haben, neue Plattform-Abzeichen.

Neu verdiente Plattform-Abzeichen stehen im Feld `bonus` der Antwort und erscheinen in der App als Bonus auf dem Erfolgsbildschirm.

**„Was zählt?“ bei Zeitraum** (`count_window`, Migration 012): Hat ein Plattform-Abzeichen ein Zeitfenster, kann man wählen:
- **Nur im Zeitraum** (Standard in der Verwaltung), z. B. „5 neue Abzeichen im Advent“: Abzeichen, Organisationen und Kombinationen zählen, wenn sie im Zeitraum zum ersten Mal verdient wurden. Orte zählen mit Check-ins im Zeitraum, App-Tage mit Kalendertagen im Zeitraum.
- **Alles bisher:** Der Zeitraum begrenzt nur, wann man das Abzeichen bekommen kann.

„Nur im Zeitraum“ gibt es nur für Abzeichen mit Regel und Zeitraum (Datenbank-Bedingung `achievements_count_window`). Organisations-Abzeichen mit Zeitraum, etwa die Adventssonntage, zählen nichts; der Zeitraum begrenzt dort nur die Vergabe.

## Seltenheit

Die API berechnet die Seltenheit je Abzeichen und Stufe aus dem Anteil der Sammelnden der Organisation (`apps/api/src/services/rarity.ts`, Schwellen in `rarityFromShare` in `packages/badge-spec`).

- Sammelnde einer Organisation sind alle, die dort mindestens ein Abzeichen haben. So wirken lokale Abzeichen nicht nur deshalb selten, weil die Plattform groß ist.
- Anteil der Personen mit mindestens dieser Stufe: bis 2 % legendär, bis 8 % episch, bis 25 % selten, sonst gewöhnlich.
- Unter `RARITY_MIN_COLLECTORS` Sammelnden (Standard 50, Testumgebung 3) ist alles gewöhnlich.
- Nach außen geht nur die Kategorie (Feld `rarity` in Sammlung, Einlöse-Ergebnis und öffentlicher Vitrine), nie Anzahlen. Platzhalter versteckter Abzeichen haben keine Seltenheit.
- Zahlen werden 5 Minuten je Organisation zwischengespeichert und nach einer Einlösung neu geladen.

## Benachrichtigungen

Postfach in der App, Einstellungen und Push (Migration 006, `apps/api/src/services/notifications.ts`, `push.ts`).

| Kategorie | Standard | Auslöser |
|---|---|---|
| `awards` | an | neues Abzeichen, neue Stufe, Kombination geschafft |
| `requests` | an | Sammelanfrage an Mitglieder einer Organisation |
| `news`, `campaigns` | aus, nur mit Einwilligung | Rundschreiben der Haupt-Admin-Organisation |
| `reminders` | aus, nur mit Einwilligung | nach 14 Tagen ohne Besuch, zwischen 17 und 19 Uhr |

- `awards` und `requests` landen immer im Postfach; Push nur, wenn die Kategorie an ist. Wer selbst scannt, sieht den Erfolg gerade auf dem Bildschirm: dann nur Postfach, kein Push.
- Werbliches und Erinnerungen werden nur zwischen 9 und 20 Uhr zugestellt. Rundschreiben: höchstens 3 in 24 Stunden.
- Push geht über die Warteschlange `push_outbox`; ein Worker im API-Prozess verschickt sie an Apple und wiederholt bei Fehlern.
- Ohne die `APNS_*`-Variablen ist Push aus, das Postfach funktioniert trotzdem. Einrichtung: [deploy/test/README.md](../deploy/test/README.md#push-einrichten-apple).

Endpunkte (alle unter `/api/v1/users/me/`): `notifications`, `notifications/read`, `notification-settings`, `push-devices`. Rundschreiben: `/api/v1/admin/broadcasts`.
