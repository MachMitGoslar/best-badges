# TestFlight

Die App gibt es in zwei Varianten. Beide können nebeneinander auf einem iPhone liegen:

| | TestFlight / Store | Entwicklung (per Kabel) |
|---|---|---|
| Bundle-ID | `de.machmit.goslar.bestbadges` | `de.machmitgoslar.bestbadges.dev` |
| Apple-Team | `B5G88R2MDX` | `JPNPSJ256T` |
| Name auf dem Home-Bildschirm | Best Badges | BB Dev (Symbol mit „DEV“) |
| Link-Schema | `bestbadges://` | `bestbadges-dev://` |
| Push (APNs) | production | Sandbox (development) |
| Server | laut `.env.production` | Debug: der Mac (`.env`), Release: laut `.env.production` |

## Einmalig (stuff, im Apple-Konto)

1. **App anlegen:** In [App Store Connect](https://appstoreconnect.apple.com) unter Apps → „+“ → „Neue App“:
   - Plattform iOS, Sprache Deutsch
   - Bundle-ID `de.machmit.goslar.bestbadges` (Team `B5G88R2MDX`). Die ID taucht in der Liste auf, sobald das erste Archiv gebaut ist, weil Xcode sie mit automatischer Signierung anlegt. Sonst unter Certificates, Identifiers & Profiles → Identifiers anlegen, mit der Fähigkeit „Push Notifications“.
   - Name: Er muss im ganzen App Store eindeutig sein. Ist „Best Badges“ vergeben, zum Beispiel „Best Badges Goslar“ nehmen. Der Name auf dem Home-Bildschirm bleibt davon unberührt.
   - SKU frei wählbar, z. B. `best-badges`.
2. **Interne Tester:** Unter TestFlight → „Interne Tests“ eine Gruppe anlegen und Personen aus dem Team hinzufügen (bis zu 100). Sie brauchen einen Zugang zu App Store Connect, mindestens mit der Rolle „Marketing“. Eine Prüfung durch Apple ist nicht nötig.
3. **Push:** Ein APNs-Schlüssel gilt nur für die Apps **seines** Teams. Für TestFlight den Schlüssel aus dem Team `B5G88R2MDX` nehmen. In `.env` setzen: `APNS_TEAM_ID=B5G88R2MDX` und `APNS_TOPICS=de.machmit.goslar.bestbadges`. Die Entwicklungs-App (anderes Team) bekommt dann keine Push-Nachrichten; ihr Postfach funktioniert trotzdem.
4. **Anmeldung testen:** Jede Testperson braucht ein Konto beim Anmeldedienst des Servers und einen Eintrag in dessen `hsp.json`.

## Jedes Mal

```bash
pnpm --filter @best-badges/app testflight
```

Das Skript läuft in diesen Schritten:
1. Es erzeugt das iOS-Projekt der TestFlight-Variante neu und prüft, dass Push auf `production` steht.
2. Es baut ein Archiv mit fortlaufender Build-Nummer (Datum.Uhrzeit) und öffnet es im Xcode-Organizer.
3. Dort lädst du es hoch: **„Distribute App“ → „TestFlight & App Store“**. Signiert wird automatisch; das Verteilungszertifikat legt Xcode beim ersten Mal selbst an.
4. Nach 10–30 Minuten ist der Build in App Store Connect verarbeitet und erscheint für die internen Tester in der TestFlight-App.

Danach für Builds per Kabel wieder die Entwicklungs-Variante erzeugen:

```bash
pnpm --filter @best-badges/app ios:dev-project
```

## Gut zu wissen

- **Exportkontrolle:** Die App nutzt nur Standard-Verschlüsselung (HTTPS). Deshalb steht `ITSAppUsesNonExemptEncryption` auf `false`, und App Store Connect fragt nicht bei jedem Build nach.
- **Berechtigungen:** Die App fragt nur nach der Kamera (QR-Codes) und nach Mitteilungen; Mikrofon und Face ID sind abgeschaltet.
- **Externe Tester** (per öffentlichem Link) brauchen später die Beta-Prüfung durch Apple. Dafür sind nötig:
  - eine Datenschutzerklärung (URL)
  - die Angaben zum Datenschutz in App Store Connect
  - eine Beschreibung des Tests
  - ein Testkonto für die Prüfer
- **Testbildschirm:** `bestbadges://dev/medaille` ist auch in der TestFlight-Fassung erreichbar. Er hilft beim Testen und sollte vor dem Store-Start entfernt oder versteckt werden.
