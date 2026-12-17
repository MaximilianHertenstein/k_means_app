---
name: K-Means-Werkstatt
description: Eine Rechentafel für den Vergleich von Datenpunkten, Mittelpunkten und Rechenwegen.
colors:
  ink: "#ffffff"
  ink-2: "#e4e4e4"
  paper: "#000000"
  paper-2: "#101010"
  paper-3: "#242424"
  muted: "#b0b0b0"
  rule: "#303030"
  rule-2: "#686868"
  focus: "#8bc7ff"
  error: "#ff8080"
  cluster-1: "#77bdff"
  cluster-2: "#ffad63"
  cluster-3: "#51e4ae"
  cluster-4: "#ff8fb7"
  cluster-5: "#cbef68"
  cluster-6: "#bf9aff"
  cluster-7: "#f7d45c"
  cluster-8: "#aec4d8"
  cluster-9: "#7bde74"
  cluster-10: "#65d8eb"
  cluster-11: "#ff8175"
  cluster-12: "#f5a2ff"
  light-ink: "#000000"
  light-ink-2: "#181818"
  light-paper: "#ffffff"
  light-paper-2: "#f5f5f5"
  light-paper-3: "#e2e2e2"
  light-muted: "#414141"
  light-rule: "#b5b5b5"
  light-rule-2: "#595959"
  light-focus: "#0059bb"
  light-error: "#a71a22"
  light-cluster-1: "#004bac"
  light-cluster-2: "#a23d00"
  light-cluster-3: "#006449"
  light-cluster-4: "#a31250"
  light-cluster-5: "#516800"
  light-cluster-6: "#6421a3"
  light-cluster-7: "#795300"
  light-cluster-8: "#364861"
  light-cluster-9: "#21661b"
  light-cluster-10: "#00647a"
  light-cluster-11: "#ad1c0c"
  light-cluster-12: "#872490"
typography:
  display:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 650
    lineHeight: 1.05
    letterSpacing: "-0.025em"
  section:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 650
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 650
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 500
    lineHeight: 1.55
  coordinate:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 550
    lineHeight: 1.55
  button:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.15
  action:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.15
rounded:
  segment: "6px"
  pill: "8px"
  group: "10px"
  panel: "12px"
  circle: "50%"
spacing:
  3xs: "2px"
  2xs: "4px"
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "40px"
  3xl: "96px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.action}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    width: "100%"
  button-primary-hover:
    backgroundColor: "{colors.ink-2}"
  button-quiet:
    textColor: "{colors.ink-2}"
    typography: "{typography.button}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
  button-text:
    textColor: "{colors.muted}"
    typography: "{typography.button}"
    rounded: "{rounded.pill}"
    padding: "0"
  button-icon:
    textColor: "{colors.muted}"
    rounded: "{rounded.pill}"
    size: "32px"
    padding: "0"
  coordinate:
    backgroundColor: "{colors.paper-2}"
    textColor: "{colors.ink}"
    typography: "{typography.coordinate}"
    rounded: "{rounded.pill}"
    height: "2.625rem"
    padding: "0 0.2rem"
  progress:
    textColor: "{colors.muted}"
    typography: "{typography.label}"
  dimensions:
    backgroundColor: "{colors.paper-2}"
    rounded: "{rounded.group}"
    padding: "3px"
  segment-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.segment}"
  point-chip:
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
  plot:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.panel}"
    width: "100%"
  assignment-card:
    textColor: "{colors.ink}"
    padding: "8px 0 0"
---

# Design System: K-Means-Werkstatt

## Overview

**Creative North Star: "Die Rechentafel"**

Auf der Rechentafel lässt sich ein Punkt von der Eingabe über die Achse bis zur Rechnung verfolgen. Kurze Kennungen wie P4 und C1 verbinden die drei Ansichten.

Die Werkzeuge stehen kompakt am Rand. Sobald die erste Zuordnung vorliegt, wird das Diagramm flacher. Direkt darunter steht die Rechnung, die erklärt, warum ein Punkt zu seinem Cluster gehört.

**Key Characteristics:**
- Schwarz und Weiß für die Bedienung
- Kreise für Punkte, Rauten für aktuelle Mittelpunkte
- Diagramm und Rechnung auf einer gemeinsamen Fläche

## Colors

Beim ersten Besuch steht weiße Schrift auf reinem Schwarz. Für den Beamer kehrt der helle Modus den Kontrast um und verwendet dunklere Clusterfarben. Der Browser merkt sich die Wahl. Die Schlüssel mit `light-` entsprechen den Überschreibungen in `src/tokens.css`.

### Primary

**Schrift und Grund** (`ink`, `paper`) tauschen für die Hauptaktion und die aktive Auswahl ihre Rollen. `ink-2` kennzeichnet Nebenaktionen und Rechenterme.

### Neutral

**Feld und Linie:** `paper-2` hebt Eingaben ab, `paper-3` markiert etwa den Mauszeiger über einer Nebenaktion. `rule` trennt Bereiche, `rule-2` fasst Eingaben ein. `muted` trägt Achsen, Koordinatenhinweise und inaktive Phasen.

### Daten und Zustände

**The C1 Rule.** Ein Cluster behält seine Nummer und denselben Farbplatz in Diagramm, Tabelle und Mittelwertrechnung. Nach zwölf Plätzen beginnt die Farbfolge von vorn.

Regionen zeigen die Clusterfarbe mit 12 % Deckkraft. Fokusblau kennzeichnet die Tastaturposition und den gerade bearbeiteten Punkt. Fehlerrot markiert ungültige Felder und die zugehörige Meldung.

## Typography

**Hanken Grotesk Variable** steht in Überschriften, Bedienelementen und Tabellen. Gleich breite Ziffern (`tabular-nums`) erleichtern den Spaltenvergleich. Die Grundgröße wächst mit der Fensterbreite von 100 % bis 125 %.

- **Überschriften:** Der Bereichstitel (`section`) ist größer als der Werkstattname (`display`). Untertitel (`title`) gliedern den Rechenweg.
- **Zahlen:** Koordinaten stehen zentriert im Feld. In der Abstandstabelle steht das Ergebnis kräftiger (650) als der Term. Das Dezimalkomma bleibt auch in Formeln erhalten.
- **Formeln:** KaTeX setzt die allgemeine Formel (1,125 rem) und die eingesetzten Mittelwerte (1,375 rem). Lange Gleichungen scrollen innerhalb ihrer Zeile.

## Layout

Unter der Kopfzeile (mindestens 4,5 rem) bleibt die linke Spalte beim Scrollen stehen. Ihre Breite folgt `clamp(22rem, 28vw, 27rem)`, bis 70 rem Fensterbreite beträgt sie 21 rem. Die Eingaben scrollen oberhalb der Aktionen. Rechts nutzt die Darstellung die restliche Breite mit `clamp(20px, 2.2vw, 48px)` Seitenabstand.

Innerhalb einer Zeile liegen 2–8 px zwischen zusammengehörigen Elementen, zwischen Gruppen meist 12–24 px. Ab 22 rem stehen eindimensionale Eingaben in zwei Spalten.

Bis 59 rem folgen Eingaben, Diagramm und Rechnung untereinander. Die Aktionen bleiben unten am Bildschirm. Bis 54 rem erhält der Fortschritt eine eigene Zeile, bis 48 rem ersetzt ein Abschnitt je Punkt die breite Abstandstabelle.

## Elevation & Depth

Die Arbeitsfläche bleibt flach und schattenlos. Feine Linien (1 px) trennen Spalten und Tabellenzeilen. Die Begriffshilfe liegt als Dialog über einer schwarzen Abdeckung mit 65 % Deckkraft.

## Shapes

Segmente sitzen mit kleineren Rundungen in ihrer gemeinsamen Fassung. Felder, Schaltflächen und Punktmarken teilen den Radius `pill`. Diagramm und Dialog haben die größte Eckrundung (`panel`). Im Diagramm steht der gefüllte Kreis für einen Datenpunkt, die offene Raute mit Kern für den aktuellen Mittelpunkt. Gestrichelte Kreise und Pfeile zeigen frühere Positionen und Verschiebungen.

## Components

- **Fortschritt:** Ein gefüllter Nummernkreis zeigt die aktuelle Phase, Häkchen zeigen abgeschlossene Phasen. Die Leiste zeigt den Stand an. Die nächste Aktion steht bei den Eingaben.
- **Aktionen:** Der nächste Schritt füllt die Spaltenbreite aus (mindestens 3 rem hoch). Zurück trägt eine Kontur, Textaktionen werden beim Überfahren unterstrichen. Beim Drücken rücken Schaltflächen um 1 px nach unten. Gesperrte Steuertasten für k haben 40 % Deckkraft.
- **Auswahl und Eingabe:** Dimension und Farbschema verwenden inverse Segmente, die Startstrategie ein Raster aus vier Optionen. Der blaue Fokusrahmen (2 px) liegt bei Zahlenfeldern innen, bei Schaltflächen außen. Fehlertexte nennen die betroffene Eingabe.
- **Diagramm:** Der Zahlenstrahl kombiniert ein Punktraster mit kurzen Maßstrichen und einer 1,5 px starken Achse. Nahe Werte stehen versetzt. Im Streudiagramm haben beide Achsen denselben Maßstab. So entstehen quadratische Rasterfelder und Abstände bleiben in allen Richtungen vergleichbar. Beschriftungen stehen nach Möglichkeit so versetzt, dass sie keine anderen Punkte verdecken. Ab drei Dimensionen treten Vektorlisten an die Stelle des Diagramms.
- **Rechenweg:** Die gewählte Zelle erhält einen 2 px starken Rahmen und 16 % Clusterfarbe. Weitere Minima tragen „gleichauf“. Punktmarken verbinden die Kennung mit einem farbigen Kreis. Die aktuelle Mittelwertrechnung steht offen, frühere Iterationen lassen sich aufklappen.

## Do's and Don'ts

### Do:

- **Do**: Zeige beim Bearbeiten einer Koordinate den zugehörigen Punkt mit einem 2 px starken Fokusring.
- **Do**: Stelle die Formel direkt vor die zugehörige Tabelle oder Mittelwertrechnung.

### Don't:

- **Don't**: Verwende die zwölf Clusterfarben nicht als alleinige Kennzeichnung der Zuordnung.
- **Don't**: Verkleinere lange Formeln nicht, um sie in die verfügbare Breite zu zwingen.
