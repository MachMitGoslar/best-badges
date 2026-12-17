#!/usr/bin/env bash
# Baut ein Archiv der TestFlight-Variante (de.machmitgoslar.bestbadges, APNs production, Testumgebung auf stuffdev)
# und öffnet es im Xcode-Organizer. Hochladen dort mit „Distribute App“ → „TestFlight & App Store“.
#
# Aufruf:  pnpm --filter @best-badges/app testflight
# Danach für Builds per Kabel wieder die Entwicklungs-Variante erzeugen:  pnpm --filter @best-badges/app ios:dev-project
set -euo pipefail
cd "$(dirname "$0")/.."
export LANG=en_US.UTF-8 CI=1
export APP_VARIANT=release
# Jede Übermittlung braucht eine höhere Build-Nummer: Datum.Uhrzeit, z. B. 261120.1430
export BUILD_NUMBER="${BUILD_NUMBER:-$(date +%y%m%d).$(date +%H%M)}"

echo "== Best Badges 0.1.0 (${BUILD_NUMBER}) für TestFlight"
pnpm web3d
# Komplett neu erzeugen: das Push-Recht (aps-environment) wird sonst aus der Entwicklungs-Variante übernommen
pnpm exec expo prebuild --platform ios --clean

ENT=ios/BestBadges/BestBadges.entitlements
[ "$(/usr/libexec/PlistBuddy -c 'Print :aps-environment' "$ENT")" = production ] || { echo "aps-environment ist nicht production"; exit 1; }

ARCHIVE="$HOME/Library/Developer/Xcode/Archives/$(date +%Y-%m-%d)/BestBadges ${BUILD_NUMBER}.xcarchive"
xcodebuild -workspace ios/BestBadges.xcworkspace -scheme BestBadges -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$ARCHIVE" -allowProvisioningUpdates archive \
  | grep -E '^(\*\*|error|warning: .*signing)' || true
[ -d "$ARCHIVE" ] || { echo "Archiv fehlt – Fehler oben"; exit 1; }

# Kurzprüfung des Archivs
APP="$ARCHIVE/Products/Applications/BestBadges.app"
echo "   Bundle-ID: $(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$APP/Info.plist")"
echo "   Version:   $(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$APP/Info.plist") ($(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$APP/Info.plist"))"
# Das Archiv ist mit dem Entwicklungsprofil signiert (Push: development); beim Hochladen signiert Xcode
# mit dem Verteilungsprofil neu, dann gilt production. Maßgeblich ist die Entitlements-Datei (oben geprüft).
echo "   Push:      production (wird beim Hochladen mit dem Verteilungsprofil gesetzt)"
open "$ARCHIVE"
echo "== Archiv im Xcode-Organizer geöffnet: „Distribute App“ → „TestFlight & App Store“"
