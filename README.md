# Best Badges

Sammelspiel für Goslar: Organisationen gestalten und vergeben Abzeichen, Bürgerinnen und Bürger sammeln sie in der App.
Konzept: [Architektur-Konzept](https://claude.ai/artifact/JLQ3bcAjBD2quuUVji4fjP) · Aufgaben: Vikunja-Projekt BBPOC

> Stand: lokaler Proof of Concept, noch nicht veröffentlicht.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `apps/api` | Badge-API (Hono, Node) |
| `apps/manage` | Verwaltungs-Website (React, Vite) mit BFF (Hono) |
| `apps/app` | Sammel-App (Expo, React Native, Skia) |
| `packages/badge-spec` | Schema des Abzeichen-Baukastens, Paletten, Icons |
| `packages/badge-render` | Spezifikation → SVG |
| `packages/api-client` | Aus OpenAPI generierter, typisierter Client |
| `dev/mock-hsp` | Ersatz für das HSP-Organisationsportal |
| `dev/mock-oidc` | Konfiguration des Ersatzes für die Goslar ID |

## Design

Oberfläche im Look „MMH Game“: MachMit!Haus-Designsystem in dunkler Fassung mit Spiel-Ebene. Alle Farben, Schriften und Radien kommen aus `packages/design-tokens`. Konzept: [docs/design-mmh-game.md](docs/design-mmh-game.md).

## Lokal starten

```bash
cp .env.example .env
pnpm install
pnpm dev:infra   # Postgres, Mock-OIDC, Mock-HSP (nur 127.0.0.1)
pnpm dev:api     # Badge-API auf http://127.0.0.1:3001 (wendet Migrationen beim Start an)
```

Verwaltung starten (BFF auf 5174, Oberfläche auf http://localhost:5173):

```bash
pnpm --filter @best-badges/manage dev
```

Die Verwaltung spricht nur mit ihrem BFF. Das BFF meldet per OIDC mit PKCE an, hält die Tokens serverseitig (Browser bekommt nur ein httpOnly-Cookie) und leitet `/api/*` an die Badge-API weiter.
API-Client neu erzeugen, wenn sich die API ändert: `pnpm --filter @best-badges/api-client generate`.

Sammel-App im iOS-Simulator (Development-Build, beim ersten Mal 10–20 Minuten):

```bash
cd apps/app && cp .env.example .env
LANG=en_US.UTF-8 pnpm exec expo run:ios --device "iPhone 17"   # baut und installiert die App
pnpm start                                                     # Metro-Bundler für spätere Starts
```

Hinweis: `patches/expo-modules-jsi@58.0.23.patch` umgeht einen Swift-6-Fehlalarm mit Xcode 26.3 (eine Zeile, Zeiger in Sendable-Hülle). Entfernen, sobald Expo das behebt.

Im Simulator gibt es keine Kamera: Codes lassen sich im Reiter „Scannen“ von Hand eingeben oder als Link `bestbadges://c/{token}` öffnen.

API-Doku (Swagger), zwei Fassungen:
- **Öffentlich** (App, Partner): http://127.0.0.1:3001/docs · http://127.0.0.1:3001/openapi.json – Entdecken, Einlösen, Sammlung, Profil, Integrationen. Versteckte Abzeichen erscheinen dort nur als `{ secret: true, id, orgId, hint }`.
- **Intern** (Verwaltung, Nachkontrolle): http://127.0.0.1:3001/internal/docs – in Produktion standardmäßig aus (`INTERNAL_DOCS`). Die Endpunkte sind unabhängig davon durch Anmeldung und Rechteprüfung geschützt.
Migrationen von Hand: `pnpm --filter @best-badges/api migrate` (SQL-Dateien in `apps/api/migrations/`).

Anmelden am Mock-OIDC: Login-Seite unter `http://localhost:8080/goslarid/authorize?…` öffnet sich aus App oder Verwaltung.
Als Benutzername `admin` (Haupt-Admin-Org), `waldpfad`, `museum` (Museum + Bibliothek) oder ein beliebiger Name (Bürger ohne Organisation) eingeben.
Die Testdaten stehen in `dev/mock-hsp/data/hsp.json`.

## Vergabe: Orte, POI, Zeiten, Plattform-Abzeichen

Details und Prüfreihenfolge: [docs/vergabe.md](docs/vergabe.md).

- **Orte** (Vorlage `place`): Einchecken nur über den Standort, ohne Code. In der Verwaltung setzt man den Ort per Karte (OpenStreetMap). In der App zeigt der Reiter „Orte“ eine Karte (Apple Karten), eingecheckt wird im Radius.
  Der Server prüft Entfernung, Genauigkeit (höchstens 150 m), den vom Gerät gemeldeten simulierten Standort und unmöglich schnelle Ortswechsel (über ~250 km/h). Der Standort der Person wird nicht gespeichert.
  Hinweise im Hintergrund sind freiwillig: Das iPhone meldet das Betreten der nächsten 18 offenen Orte per Geofence, die App zeigt eine lokale Mitteilung. Dafür braucht sie Standort „Immer“.
  Unter Android braucht die Karte `GOOGLE_MAPS_API_KEY` beim Build.
- **Orte im Simulator testen:** Der iOS-Simulator meldet jeden Standort als simuliert. Lokal in `.env` `PLACE_ALLOW_MOCKED=true` setzen und die API neu starten; die übrigen Prüfungen bleiben. Mit `NODE_ENV=production` (alle Docker-Images, auch die Testumgebung) startet die API dann nicht.
- **POI** aus dem HSP (Geschäfte, Filialen): Ein Abzeichen gehört der Organisation oder einem ihrer POI. Codes und Orte können an einem POI hängen und übernehmen Standort, Namen und Öffnungszeiten. Die API hält eine Kopie für die App (`GET /api/v1/pois`).
- **Zeitgebunden:** Ein Zeitfenster am Abzeichen („Limited Edition“) gilt für alle Vergabewege; wer es hat, behält es. Feste Zeiten (Wochentage und Uhrzeit, Europe/Berlin) gelten für einzelne Codes und Orte.
- **Plattform-Abzeichen**: Nur die Haupt-Admin-Organisation kann einem Abzeichen eine Regel geben (`auto_rule`: App genutzt, Abzeichen gesammelt, Organisationen, Orte, Kombinationen). Diese Abzeichen werden automatisch vergeben und brauchen keine Codes.
  Der Fortschritt ist der Wert der Kennzahl (`apps/api/src/services/rules.ts`), Plattform-Abzeichen zählen selbst nicht mit. Mit Zeitraum lässt sich wählen, ob nur zählt, was im Zeitraum passiert ist („Was zählt?“).
  Die App meldet beim Öffnen den Tag (nur das Datum, `POST /api/v1/users/me/activity`). Einmal am Tag prüft der Server dabei alle Regeln, so bekommen auch Personen, die schon vorher gesammelt haben, ihre Plattform-Abzeichen.
- **Seltenheit** (gewöhnlich bis legendär) berechnet die API je Abzeichen und Stufe aus dem Anteil der Sammelnden der Organisation. Unter `RARITY_MIN_COLLECTORS` Sammelnden (Standard 50) ist alles gewöhnlich. Nach außen geht nur die Kategorie, nie Anzahlen.

## Benachrichtigungen

Die App hat ein Postfach. Neue Abzeichen und Sammelanfragen sind an; Neuigkeiten, Sonderaktionen und Erinnerungen nur nach Einwilligung. Rundschreiben verschickt die Haupt-Admin-Organisation in der Verwaltung unter „Rundschreiben“.
Push läuft über Apple und ist ohne die `APNS_*`-Variablen aus; das Postfach funktioniert trotzdem. Regeln: [docs/vergabe.md](docs/vergabe.md#benachrichtigungen), Einrichtung: [deploy/test/README.md](deploy/test/README.md#push-einrichten-apple).

## 3D-Medaille auf dem iPhone testen

Ohne Netzwerk, mit eigenem Testbildschirm: [docs/geraetetest-3d.md](docs/geraetetest-3d.md).

## Tests

```bash
pnpm test
```

Die API-Tests laufen gegen eine echte Postgres-Datenbank `badges_test` im lokalen Stack (`pnpm dev:infra` vorher starten). Sie wird automatisch angelegt und vor jeder Testdatei geleert.

## Testumgebung

Server, Deploy, Testdaten und Push-Einrichtung: [deploy/test/README.md](deploy/test/README.md).

## Badge-Vorschau

```bash
pnpm --filter @best-badges/badge-render preview   # erzeugt packages/badge-render/preview/index.html
```
