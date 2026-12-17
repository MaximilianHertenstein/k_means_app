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
- Die Oberfläche startet schwarz mit weißer Schrift. Oben rechts schaltet die Sonne auf den hellen Modus für den Beamer, der Mond zurück auf Schwarz. Der Browser merkt sich die Auswahl.
- Datenpunkte einzeln oder als Text eingeben. Bei n Punkten gilt 1 ≤ k ≤ n.
- Startmittelpunkte auf vier Wegen festlegen:
  - erste k Datenpunkte,
  - zufällig aus den Datenpunkten (ohne Zurücklegen),
  - zufällig im Bereich der Datenpunkte,
  - selbst gewählt über Zahleneingaben oder Ziehen im Diagramm.
- Schritt zurück, Rückgängig für Datenänderungen und Bestätigung vor dem Verwerfen eines Laufs.
- Der Browser speichert Eingaben, Startwerte und den aktuellen Schritt lokal. Auch nach dem Neuladen kannst du jeden Rechenschritt zurücknehmen.
- Begriffshilfe über „Hilfe“ im Kopfbereich.
- Iterationen einzeln ausführen:
  1. Punkte dem nächstgelegenen Mittelpunkt zuordnen,
  2. Mittelpunkte als Mittelwert der zugeordneten Punkte neu berechnen.
- Vollständiger Rechenweg:
  - quadrierter euklidischer Abstand jedes Punktes zu jedem Cluster mit ausgeschriebener Rechnung,
  - daraus folgende Zuordnung und Übersicht, welche Punkte zu welchem Cluster gehören,
  - Mittelwertbildung pro Cluster und Dimension als LaTeX-Bruch (KaTeX),
  - Vergleich alter und neuer Mittelpunkte sowie Konvergenzhinweis.
- Visualisierung für 1D und 2D mit Achsen, Cluster-Regionen, Mittelpunkten und Zuordnungslinien. Höhere Dimensionen werden als Vektoren und im Rechenweg dargestellt.

## Fachliche Hinweise

- Zugeordnet wird über den quadrierten euklidischen Abstand. Bei Gleichstand gewinnt der kleinere Clusterindex.
- Die App rechnet mit ungerundeten Werten. „≈“ kennzeichnet gerundete Rechnungen.
- Ein leerer Cluster behält seinen bisherigen Mittelpunkt.
- Der Lauf endet, sobald sich die Mittelpunkte nicht mehr ändern, spätestens nach 100 Iterationen.
- Alle Berechnungen und Daten bleiben lokal im Browser.

## Technik

Svelte 5 mit TypeScript und Vite, Node.js 24. Formeln werden mit KaTeX als LaTeX gesetzt. Hanken Grotesk wird über Fontsource lokal ausgeliefert. Es gibt kein Backend.

## Deployment auf GitHub Pages

Die App ist unter [maximilianhertenstein.github.io/k_means_app](https://maximilianhertenstein.github.io/k_means_app/) veröffentlicht.

Der Produktionsbuild verwendet relative Asset-Pfade (`./assets/...`). Der [Pages-Workflow](.github/workflows/deploy.yml) führt bei jedem Push auf `main` die Typprüfung (`npm run check`) und die Rechentests (`npm test`) aus, baut die App und veröffentlicht `dist` über GitHub Pages. Er lässt sich auch über **Actions → Deploy to GitHub Pages → Run workflow** starten.

Für eine eigene Domain kann unter **Settings → Pages → Custom domain** eine Domain hinterlegt werden. Das leere `public/.nojekyll` verhindert eine unnötige Jekyll-Verarbeitung durch GitHub Pages.
