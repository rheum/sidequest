# Sidequest

Sidequest ist eine installierbare Web-App gegen das ewige Aufschieben: Sie zieht eine zufällige Aufgabe aus deinem persönlichen Bestand und lässt dich immer nur eine Quest gleichzeitig annehmen.

Die App läuft vollständig im Browser. Sie benötigt keinen eigenen Server und speichert alle Aufgabendaten in `sidequests-v1.json` im privaten `appDataFolder` des jeweils verbundenen Google Drive. Dieser Ordner ist in der normalen Drive-Oberfläche unsichtbar und nur für diese App zugänglich.

## Funktionen

- Aufgaben mit Titel und optionaler Beschreibung erstellen und bearbeiten
- Gleichverteilte zufällige Sidequest ziehen
- Genau eine aktive Sidequest
- Vorschläge für 24 Stunden zurückstellen, ausblenden oder löschen
- Sidequests erledigen oder zurück in den Pool legen
- Erledigte und ausgeblendete Aufgaben wiederherstellen
- Installierbare PWA für Android, iPhone und Desktop
- Serielle Drive-Schreibvorgänge, Wiederholungen bei temporären Fehlern und Schutz ungültiger Daten

## Lokale Entwicklung

Voraussetzungen: Node.js 22.12 oder neuer und npm.

```bash
npm install
cp .env.example .env
npm run dev
```

In `.env` wird die öffentliche Google-Web-Client-ID hinterlegt:

```dotenv
VITE_GOOGLE_CLIENT_ID=123456789-example.apps.googleusercontent.com
```

Die Client-ID ist kein Geheimnis und darf im Browser-Build enthalten sein. Ein Client-Secret darf dagegen niemals in diesem Projekt abgelegt werden.

## Google Cloud einrichten

1. In der [Google Cloud Console](https://console.cloud.google.com/) ein Projekt erstellen oder auswählen.
2. Unter „APIs und Dienste“ die **Google Drive API** aktivieren.
3. Den OAuth-Consent-Screen konfigurieren. Als benötigten Scope ausschließlich `https://www.googleapis.com/auth/drive.appdata` eintragen.
4. Für die erste Testphase die gewünschten Google-Konten als Testnutzer ergänzen.
5. Unter „Anmeldedaten“ eine **OAuth-Client-ID → Webanwendung** erstellen.
6. Als autorisierte JavaScript-Quellen eintragen:
   - `http://localhost:5173`
   - `https://<github-benutzer>.github.io`
7. Die erzeugte Client-ID lokal in `.env` und bei GitHub als Repository-Variable `VITE_GOOGLE_CLIENT_ID` hinterlegen.

Für weitere Nutzer muss der OAuth-Consent-Screen später von „Test“ auf „Produktion“ veröffentlicht werden. Weil ausschließlich `drive.appdata` verwendet wird, kann die App weder andere Drive-Dateien sehen noch auf einen gemeinsamen Datenspeicher zugreifen.

## Tests und Build

```bash
npm run typecheck
npm test
npm run build
```

Für die Browser-Tests muss Chromium einmal installiert werden:

```bash
npx playwright install chromium
npm run test:e2e
```

Der Produktions-Build liegt anschließend in `dist/`. Der Basispfad ist für das Repository `sidequest` auf `/sidequest/` eingestellt. Für eine andere Repository-Bezeichnung kann beim Build `BASE_PATH=/anderer-name/` gesetzt werden.

## GitHub Pages veröffentlichen

1. Das Repository auf GitHub unter dem Namen `sidequest` anlegen und den Code auf den Branch `main` pushen.
2. Unter **Settings → Secrets and variables → Actions → Variables** die Variable `VITE_GOOGLE_CLIENT_ID` setzen.
3. Unter **Settings → Pages → Build and deployment** als Quelle **GitHub Actions** auswählen.
4. Einen Push auf `main` ausführen.

Der Workflow `.github/workflows/ci.yml` prüft Typen, Tests und Build. Anschließend veröffentlicht er denselben Stand unter:

```text
https://<github-benutzer>.github.io/sidequest/
```

## Installation auf dem Handy

- **Android:** Seite in Chrome öffnen, Browsermenü öffnen und „App installieren“ auswählen.
- **iPhone/iPad:** Seite in Safari öffnen, „Teilen“ wählen und „Zum Home-Bildschirm“ antippen.

Die statische App-Oberfläche kann offline starten. Aufgabendaten werden bewusst weder lokal gespeichert noch offline verändert. Zum Laden und Speichern muss Google Drive verbunden sein.

## Daten- und Konfliktverhalten

- Access Tokens existieren nur im Arbeitsspeicher und verschwinden beim Schließen oder Neuladen der App.
- Vor jeder Änderung wird der aktuelle Drive-Stand erneut geladen.
- Zeitgleiche Änderungen auf mehreren Geräten werden nicht zusammengeführt; der letzte erfolgreiche Schreibvorgang gewinnt.
- Ungültige oder unbekannte Dateiformate werden niemals überschrieben. Die Rohdatei kann zur Reparatur heruntergeladen werden.
- Mehrere gleichnamige Datendateien werden angezeigt und können nach Bestätigung bereinigt werden.
