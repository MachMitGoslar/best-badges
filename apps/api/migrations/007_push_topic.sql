-- Push-Topic (= Bundle-ID der App) je Gerät: TestFlight-/Store-App und Entwicklungs-App haben verschiedene IDs,
-- Apple stellt eine Mitteilung nur mit dem passenden Topic zu. Leer = Standard-Topic des Servers.
ALTER TABLE push_devices ADD COLUMN topic text NOT NULL DEFAULT '' CHECK (topic = '' OR topic ~ '^[A-Za-z0-9.-]{3,155}$');
