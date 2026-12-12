# K-Means-Werkstatt

Interaktives Übungswerkzeug für den k-means-Algorithmus (Lloyd-Verfahren) mit Svelte 5. Datenpunkte, Startmittelpunkte und jede Iteration lassen sich Schritt für Schritt nachvollziehen.

## Starten

```bash
npm install
npm run dev
```

Danach die angezeigte lokale Adresse im Browser öffnen. Für einen Produktionsbuild:

```bash
npm run build
npm run preview
```

## Funktionen

- Dimension von 1 bis 5 einstellen.
- Datenpunkte komfortabel in einer Tabelle eingeben; k muss kleiner als die Anzahl der Punkte sein.
- Startmittelpunkte auf drei Wegen festlegen:
  - erste k Datenpunkte,
  - zufällig aus den Datenpunkten (ohne Zurücklegen),
  - manuell über Zahleneingaben oder Ziehen im Diagramm.
- Iterationen einzeln ausführen:
  1. Punkte dem nächstgelegenen Mittelpunkt zuordnen,
  2. Mittelpunkte als Mittelwert der zugeordneten Punkte neu berechnen.
- Alternativ automatisch bis zur Konvergenz laufen lassen (höchstens 100 Iterationen).
- Vollständiges Rechenprotokoll:
  - quadrierter euklidischer Abstand jedes Punktes zu jedem Cluster mit ausgeschriebener Rechnung,
  - kleinster Abstand und daraus folgende Zuordnung,
  - Mittelwertbildung pro Cluster und Dimension,
  - Vergleich alter und neuer Mittelpunkte sowie Konvergenzhinweis.
- Visualisierung für 1D und 2D mit Achsen, Cluster-Regionen, Mittelpunkten und Zuordnungslinien. Höhere Dimensionen werden als Vektoren und im Protokoll dargestellt.

## Fachliche Hinweise

- Zugeordnet wird über den quadrierten euklidischen Abstand. Bei Gleichstand gewinnt der kleinere Clusterindex.
- Ein leerer Cluster behält seinen bisherigen Mittelpunkt.
- Der Lauf endet, sobald sich die Mittelpunkte nicht mehr ändern, spätestens nach 100 Iterationen.
- Alle Berechnungen und Daten bleiben lokal im Browser.

## Technik

Svelte 5 mit TypeScript und Vite. Die Schriften Hanken Grotesk, Newsreader und IBM Plex Mono werden über Fontsource lokal ausgeliefert. Es gibt kein Backend.

## Deployment auf GitHub Pages

Die App wird als statische Single-Page-Anwendung gebaut. Im Produktionsbuild verwendet Vite relative Asset-Pfade (`./assets/...`), damit sie unter `https://<user>.github.io/<repo>/` und unter einer eigenen Domain funktioniert.

Das lokale Git-Repository ist bereits angelegt und enthält den ersten Commit. Für die Veröffentlichung:

1. Auf GitHub ein neues, leeres Repository anlegen (ohne README).
2. Im Repository unter **Settings → Pages → Build and deployment** als **Source** die Option **GitHub Actions** wählen.
3. Remote hinzufügen und den Branch `main` pushen:

   ```bash
   git remote add origin https://github.com/<user>/<repo>.git
   git push -u origin main
   ```

4. Der Workflow `.github/workflows/deploy.yml` läuft bei jedem Push auf `main` oder manuell über **Actions → Deploy to GitHub Pages → Run workflow**. Er installiert die Abhängigkeiten, prüft die Typen, baut die App und veröffentlicht `dist`.
5. Die veröffentlichte URL steht anschließend im Deploy-Job und unter **Settings → Pages**.

Falls Pages beim ersten Push noch nicht aktiviert war, den Workflow nach dem Umstellen der Source einmal über **Actions** manuell starten.

Falls du den Quellcode ohne `.git`-Ordner weiterreichst, kann ein neues Repository so angelegt werden:

```bash
git init -b main
git add .
git commit -m "K-Means-Werkstatt für GitHub Pages vorbereiten"
git remote add origin https://github.com/<user>/<repo>.git
git push -u origin main
```

Für eine eigene Domain kann unter **Settings → Pages → Custom domain** eine Domain hinterlegt werden. Die relative Basis bleibt dabei unverändert. Das leere `public/.nojekyll` verhindert eine unnötige Jekyll-Verarbeitung durch GitHub Pages.

