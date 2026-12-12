# K-Means-Werkstatt

Interaktives Übungswerkzeug für den K-Means-Algorithmus (Lloyd-Verfahren) mit Svelte 5. Datenpunkte, Startmittelpunkte und jede Iteration lassen sich Schritt für Schritt nachvollziehen.

**Live-Demo:** [maximilianhertenstein.github.io/k_means_app](https://maximilianhertenstein.github.io/k_means_app/)

## Starten

Voraussetzung: Node.js 24 oder neuer.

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

- Startet mit einem 1D-Beispiel; Dimension von 1 bis 5 einstellbar.
- Datenpunkte komfortabel in einer Tabelle eingeben, per Text einfügen oder einzeln ergänzen; k muss kleiner als die Anzahl der Punkte sein.
- Startmittelpunkte auf drei Wegen festlegen:
  - erste k Datenpunkte,
  - zufällig aus den Datenpunkten (ohne Zurücklegen, mit reproduzierbarem Seed),
  - manuell über Zahleneingaben oder Ziehen im Diagramm.
- Schritt zurück, Rückgängig für Datenänderungen und Bestätigung vor dem Verwerfen eines Laufs.
- Automatisches Speichern des Arbeitsstands im Browser; nach einem Reload geht der Lauf nicht verloren.
- Begriffshilfe über „Hilfe“ im Kopfbereich.
- Iterationen einzeln ausführen:
  1. Punkte dem nächstgelegenen Mittelpunkt zuordnen,
  2. Mittelpunkte als Mittelwert der zugeordneten Punkte neu berechnen.
- Alternativ automatisch bis zur Konvergenz laufen lassen (höchstens 100 Iterationen, mit einstellbarem Tempo).
- Vollständiges Rechenprotokoll:
  - quadrierter euklidischer Abstand jedes Punktes zu jedem Cluster mit ausgeschriebener Rechnung,
  - kleinster Abstand und daraus folgende Zuordnung,
  - explizite Übersicht, welche Punkte zu welchem Cluster gehören,
  - Mittelwertbildung pro Cluster und Dimension als LaTeX-Bruch (KaTeX),
  - Vergleich alter und neuer Mittelpunkte sowie Konvergenzhinweis.
- Visualisierung für 1D und 2D mit Achsen, Cluster-Regionen, Mittelpunkten und Zuordnungslinien. Höhere Dimensionen werden als Vektoren und im Protokoll dargestellt.

## Fachliche Hinweise

- Zugeordnet wird über den quadrierten euklidischen Abstand. Bei Gleichstand gewinnt der kleinere Clusterindex.
- Ein leerer Cluster behält seinen bisherigen Mittelpunkt.
- Der Lauf endet, sobald sich die Mittelpunkte nicht mehr ändern, spätestens nach 100 Iterationen.
- Alle Berechnungen und Daten bleiben lokal im Browser.

## Technik

Svelte 5 mit TypeScript und Vite, Node.js 24. Formeln werden mit KaTeX als LaTeX gesetzt. Die Schriften Hanken Grotesk, Newsreader und IBM Plex Mono werden über Fontsource lokal ausgeliefert. Es gibt kein Backend.

## Deployment auf GitHub Pages

Die App ist unter [maximilianhertenstein.github.io/k_means_app](https://maximilianhertenstein.github.io/k_means_app/) veröffentlicht.

Der Produktionsbuild verwendet relative Asset-Pfade (`./assets/...`) und funktioniert damit sowohl unter dem Repository-Unterpfad als auch unter einer eigenen Domain. Der Workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) prüft bei jedem Push auf `main` die Typen, baut die App und veröffentlicht `dist` über GitHub Pages. Er kann auch manuell über **Actions → Deploy to GitHub Pages → Run workflow** gestartet werden.

Für eine eigene Domain kann unter **Settings → Pages → Custom domain** eine Domain hinterlegt werden. Das leere `public/.nojekyll` verhindert eine unnötige Jekyll-Verarbeitung durch GitHub Pages.
