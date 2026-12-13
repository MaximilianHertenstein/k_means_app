<script lang="ts">
  import { onMount, tick } from 'svelte';
  import {
    MAX_ITERATIONS,
    assignPoints,
    axisLabel,
    cloneCenters,
    clusterMembers,
    computeUpdate,
    countChangedAssignments,
    formatCoord,
    formatInputNumber,
    isCoordinate,
    parseNumber,
    randomCentersBetween,
    sameCenters,
    sampleIndices,
    type AssignmentResult,
    type InitInfo,
    type IterationRecord,
    type Point,
  } from './lib/kmeans';
  import { clusterColor } from './lib/palette';
  import Plot from './lib/Plot.svelte';
  import Protocol from './lib/Protocol.svelte';

  type Stage = 'setup' | 'init' | 'run' | 'done';

  interface SetupUndo {
    dimension: number;
    pointsDraft: string[][];
    kDraft: string;
    message: string;
  }

  interface PersistedState {
    version: 2;
    dimension: number;
    pointsDraft: string[][];
    kDraft: string;
    stage: Stage;
    startCenters: Point[];
    centerDraft?: string[][];
    initMethod: InitInfo['method'];
    initIndices: number[] | null;
    steps: number;
    showRegions: boolean;
  }

  const STORAGE_KEY = 'k-means-werkstatt:v1';
  const DIMENSIONS = [1, 2, 3, 4, 5] as const;

  const EXAMPLES: Record<number, { points: number[][]; k: number }> = {
    1: {
      points: [[1], [7], [12.5], [1.6], [2.4], [3.1], [7.4], [8.2], [13.1], [14]],
      k: 3,
    },
    2: {
      points: [
        [1.6, 1.4],
        [6.2, 2.1],
        [4.1, 7.4],
        [2.2, 2.5],
        [2.4, 1.7],
        [7.1, 2.7],
        [6.8, 1.2],
        [4.7, 8.2],
        [5.3, 7.1],
      ],
      k: 3,
    },
    3: {
      points: [
        [1, 1, 1],
        [7, 7, 7],
        [1.4, 2, 1.2],
        [7.5, 8, 6.8],
        [2, 1.5, 1.7],
        [8, 7.2, 7.4],
      ],
      k: 2,
    },
    4: {
      points: [
        [1, 2, 1, 2],
        [7, 8, 7, 6],
        [1.5, 2.4, 1.2, 2.2],
        [7.4, 7.6, 7.8, 6.5],
        [2, 1.4, 1.8, 1.6],
        [8, 7.2, 6.9, 7.3],
      ],
      k: 2,
    },
    5: {
      points: [
        [1, 2, 1, 2, 1],
        [7, 8, 7, 6, 8],
        [1.5, 2.4, 1.2, 2.2, 1.4],
        [7.4, 7.6, 7.8, 6.5, 7.2],
        [2, 1.4, 1.8, 1.6, 1.2],
        [8, 7.2, 6.9, 7.3, 7.7],
      ],
      k: 2,
    },
  };

  function exampleDrafts(dimension: number): string[][] {
    return EXAMPLES[dimension].points.map((point) => point.map(formatInputNumber));
  }

  let stage = $state<Stage>('setup');
  let dimension = $state<number>(1);
  let pointsDraft = $state<string[][]>(exampleDrafts(1));
  let kDraft = $state<string>('3');
  let setupAttempted = $state(false);
  let setupError = $state('');
  let setupErrorField = $state<{ row: number; dimensionIndex: number } | null>(null);
  let setupErrorTarget = $state<'points' | 'k' | null>(null);
  let setupUndo = $state<SetupUndo | null>(null);
  let setupUndoTimer: ReturnType<typeof setTimeout> | undefined;
  let pasteText = $state('');

  const k = $derived(parseNumber(kDraft) ?? NaN);
  const validK = $derived(Number.isInteger(k) && k >= 1 && k <= pointsDraft.length);
  let centers = $state<Point[]>([]);
  let startCenters = $state<Point[]>([]);
  let centerDraft = $state<string[][]>([]);
  let initMethod = $state<InitInfo['method']>('first');
  let initIndices = $state<number[] | null>(null);
  let centerErrorIndex = $state<number | null>(null);
  const centerError = $derived(centerErrorIndex === null ? '' : `C${centerErrorIndex + 1}: Bitte eine gültige Zahl eintragen.`);

  let pending = $state.raw<AssignmentResult | null>(null);
  let history = $state.raw<IterationRecord[]>([]);

  let showRegions = $state(true);
  let hydrated = $state(false);
  let helpDialog = $state<HTMLDialogElement | null>(null);

  const latest = $derived(history.length > 0 ? history[history.length - 1] : null);
  const iteration = $derived(history.length + 1);
  const assignments = $derived(pending?.assignments ?? latest?.assignment.assignments ?? null);
  const converged = $derived(latest?.update.converged ?? false);
  const limitReached = $derived(!converged && history.length >= MAX_ITERATIONS);
  const currentStep = $derived(stage === 'setup' ? 1 : stage === 'init' ? 2 : stage === 'run' ? 3 : 4);
  const initInfo = $derived<InitInfo | null>(
    stage === 'setup'
      ? null
      : {
          method: initMethod,
          indices: initIndices,
          centers: stage === 'init' ? centers : startCenters,
        },
  );
  const ghostCenters = $derived.by(() => {
    if (stage === 'run' && pending === null && latest && !latest.update.converged) {
      return latest.update.centersBefore;
    }
    if (stage === 'done' && startCenters.length > 0 && !sameCenters(startCenters, centers)) {
      return startCenters;
    }
    return null;
  });
  const ghostLabel = $derived(stage === 'done' ? 'Start' : 'vorher');
  const staleAssignments = $derived(
    (stage === 'run' || stage === 'done') && pending === null && latest !== null && !latest.update.converged,
  );
  const regionCenters = $derived(staleAssignments && latest ? latest.update.centersBefore : null);
  const points = $derived.by(() => {
    const preview: Point[] = [];
    for (const row of pointsDraft) {
      const parsed = row.map(parseNumber);
      if (!parsed.every((value) => value !== null)) return [];
      preview.push(parsed);
    }
    return preview;
  });
  const draftHasInvalid = $derived(points.length !== pointsDraft.length);
  const plotCenters = $derived(stage === 'setup' ? [] : centers);
  const plotAssignments = $derived(stage === 'run' || stage === 'done' ? assignments : null);
  const plotEditable = $derived(stage === 'init');
  const showConnections = $derived(stage === 'run' && pending !== null);
  const plotMembers = $derived(clusterMembers(plotAssignments, plotCenters.length));
  const memberCounts = $derived(plotMembers.map((members) => members.length));
  const chartTitle = $derived(
    dimension === 1 ? 'Zahlenstrahl' : dimension === 2 ? 'Streudiagramm' : 'Daten und Mittelpunkte',
  );
  const primaryLabel = $derived.by(() => {
    if (stage === 'setup') return 'Weiter';
    if (stage === 'init') return 'Iteration starten';
    if (stage === 'done') return 'Neue Startwerte';
    return pending ? 'Mittelpunkte berechnen' : 'Punkte zuordnen';
  });
  const canGoBack = $derived(stage === 'init' || pending !== null || latest !== null);
  const backLabel = $derived(stage === 'init' ? 'Zurück zu den Daten' : 'Schritt zurück');
  const dockAlert = $derived(
    stage === 'setup' ? setupError : stage === 'init' ? centerError : '',
  );

  function dimensionLabel(value: number): string {
    if (value === 1) return '1D · Zahlenstrahl';
    if (value === 2) return '2D · Ebene';
    return `${value}D · nur Rechnung`;
  }

  function focusElement(id: string, block: ScrollLogicalPosition = 'center') {
    const element = document.getElementById(id);
    element?.scrollIntoView({ block, behavior: 'auto' });
    (element as HTMLInputElement | null)?.focus();
  }

  async function focusInvalidSetupField(row: number, dimensionIndex: number) {
    await tick();
    focusElement(`point-${row}-${dimensionIndex}`);
  }

  function clearSetupError() {
    setupError = '';
    setupErrorField = null;
    setupErrorTarget = null;
  }

  function rememberSetupUndo(message: string) {
    setupUndo = {
      dimension,
      pointsDraft: pointsDraft.map((row) => [...row]),
      kDraft,
      message,
    };
    if (setupUndoTimer) clearTimeout(setupUndoTimer);
    setupUndoTimer = setTimeout(() => {
      setupUndo = null;
    }, 12000);
  }

  function undoSetup() {
    if (!setupUndo) return;
    dimension = setupUndo.dimension;
    pointsDraft = setupUndo.pointsDraft;
    kDraft = setupUndo.kDraft;
    setupUndo = null;
    if (setupUndoTimer) clearTimeout(setupUndoTimer);
    clearSetupError();
    setupAttempted = false;
  }

  function undoRunStep() {
    if (pending) {
      pending = null;
    } else if (latest) {
      centers = latest.centersBefore;
      pending = latest.assignment;
      history = history.slice(0, -1);
      stage = 'run';
    }
  }

  function requestRestartInitialization() {
    if (stage === 'done' && !window.confirm('Lauf verwerfen und neue Startwerte wählen? Die Datenpunkte bleiben erhalten.')) return;
    if (stage === 'init' && initMethod !== 'first' && !window.confirm('Startwerte auf die ersten k Punkte zurücksetzen?')) return;
    restartInitialization();
  }

  function requestEditData() {
    if (stage !== 'setup') {
      const proceed = window.confirm(
        'Aktuellen Lauf und Startwerte verwerfen? Die eingegebenen Datenpunkte bleiben erhalten.',
      );
      if (!proceed) return;
    }
    resetToSetup();
  }

  function openHelp() {
    helpDialog?.showModal();
  }

  function closeHelp() {
    helpDialog?.close();
  }

  function primaryAction() {
    if (stage === 'setup') {
      void startInitialization();
      return;
    }
    if (stage === 'init') {
      startIterations();
      return;
    }
    if (stage === 'done') {
      requestRestartInitialization();
      return;
    }
    if (pending) doUpdate();
    else doAssign();
  }

  function backAction() {
    if (stage === 'init') {
      resetToSetup();
      return;
    }
    undoRunStep();
  }

  function handleShortcut(event: KeyboardEvent) {
    if (helpDialog?.open || event.repeat || !event.altKey || event.key !== 'Enter') return;
    const target = event.target as HTMLElement | null;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      target?.isContentEditable
    ) {
      return;
    }
    event.preventDefault();
    primaryAction();
  }

  function isDraft(rows: unknown, size: number): rows is string[][] {
    return Array.isArray(rows) && rows.every((row) =>
      Array.isArray(row) && row.length === size && row.every((cell) => typeof cell === 'string'));
  }

  function restorePersistedState(raw: string) {
    const data = JSON.parse(raw);
    if (data?.version !== 1 && data?.version !== 2) return;
    if (!DIMENSIONS.includes(data.dimension) || !isDraft(data.pointsDraft, data.dimension)) return;
    if (typeof data.kDraft !== 'string') return;
    dimension = data.dimension;
    pointsDraft = data.pointsDraft;
    kDraft = data.kDraft;
    showRegions = data.showRegions !== false;
    if (!['init', 'run', 'done'].includes(data.stage) || draftHasInvalid || !validK) return;

    // Rebuild calculations from the original centers, including older v1 saves.
    const initial = data.version === 1 && data.stage === 'init' ? data.centers : data.startCenters;
    if (!Array.isArray(initial) || initial.length !== k || !initial.every((row) =>
      Array.isArray(row) && row.length === dimension &&
      row.every(isCoordinate))) return;
    const steps = data.version === 1
      ? 2 * (Array.isArray(data.history) ? data.history.length : 0) + Number(Boolean(data.pending))
      : data.steps;
    if (!Number.isInteger(steps) || steps < 0 || steps > 2 * MAX_ITERATIONS) return;

    centers = initial;
    initMethod = data.initMethod === 'between' ? 'between' : 'manual';
    const indices = data.initIndices;
    if ((data.initMethod === 'first' || data.initMethod === 'random') &&
        Array.isArray(indices) && indices.length === k && new Set(indices).size === k &&
        indices.every((index, i) => Number.isInteger(index) && points[index] &&
          (data.initMethod !== 'first' || index === i)) &&
        sameCenters(centers, indices.map((index) => points[index]))) {
      initIndices = indices;
      initMethod = data.initMethod;
    }
    if (data.stage === 'init') {
      stage = 'init';
      centerDraft = centers.map((row) => row.map(formatInputNumber));
      if (initMethod === 'manual' && isDraft(data.centerDraft, dimension) && data.centerDraft.length === k) {
        centerDraft = data.centerDraft;
        centerDraft.forEach((row, i) => row.forEach((value, j) => {
          centers[i][j] = parseNumber(value) ?? centers[i][j];
        }));
      }
      return;
    }
    startCenters = cloneCenters(centers);
    stage = 'run';
    for (let i = 0; i < steps && stage === 'run'; i++) {
      if (pending) doUpdate();
      else doAssign();
    }
  }

  onMount(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) restorePersistedState(stored);
    } catch {
      // localStorage can be unavailable in private modes; the app still works.
    }
    hydrated = true;
    return () => {
      if (setupUndoTimer) clearTimeout(setupUndoTimer);
    };
  });

  $effect(() => {
    if (!hydrated) return;
    const state: PersistedState = {
      version: 2,
      dimension,
      pointsDraft,
      kDraft,
      stage,
      startCenters: stage === 'init' ? centers : startCenters,
      centerDraft: stage === 'init' ? centerDraft : undefined,
      initMethod,
      initIndices,
      steps: history.length * 2 + Number(pending !== null),
      showRegions,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage may be full or disabled; never interrupt the exercise.
    }
  });

  function resetRunState() {
    pending = null;
    history = [];
    centerErrorIndex = null;
  }

  function changeDimension(next: number, select: HTMLSelectElement) {
    if (stage !== 'setup' || next === dimension) return;
    if (next < dimension && pointsDraft.some((row) => row.slice(next).some((value) => value.trim() !== ''))) {
      const proceed = window.confirm(
        `Auf ${next}D wechseln? Die zusätzlichen Koordinaten gehen verloren.`,
      );
      if (!proceed) {
        select.value = String(dimension);
        return;
      }
    }
    rememberSetupUndo('Dimension geändert');
    dimension = next;
    pointsDraft = pointsDraft.map((row) =>
      Array.from({ length: next }, (_, index) => row[index] ?? '0'),
    );
    clearSetupError();
    setupAttempted = false;
  }

  function loadExample() {
    rememberSetupUndo('Beispieldaten geladen');
    const example = EXAMPLES[dimension];
    pointsDraft = example.points.map((point) => point.map(formatInputNumber));
    kDraft = String(example.k);
    setupAttempted = false;
    clearSetupError();
  }

  async function addPoint() {
    const nextIndex = pointsDraft.length;
    rememberSetupUndo(`P${nextIndex + 1} hinzugefügt`);
    pointsDraft = [...pointsDraft, Array.from({ length: dimension }, () => '')];
    clearSetupError();
    await tick();
    focusElement(`point-${nextIndex}-0`);
  }

  function removePoint(index: number) {
    rememberSetupUndo(`P${index + 1} entfernt`);
    pointsDraft = pointsDraft.filter((_, rowIndex) => rowIndex !== index);
    clearSetupError();
  }

  function applyPaste() {
    const lines = pasteText
      .split(/\r?\n/)
      .filter((line) => line.trim());
    setupErrorTarget = 'points';
    setupErrorField = null;
    if (lines.length === 0) {
      setupError = 'Der Einfügebereich ist leer.';
      return;
    }

    const rows: string[][] = [];
    for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
      const cells = lines[lineIndex].split(/[;\t]/).flatMap((cell) => cell.trim().split(/ +/));
      if (cells.length !== dimension) {
        setupError = `Zeile ${lineIndex + 1}: ${dimension} ${dimension === 1 ? 'Wert' : 'Werte'} erwartet, ${cells.length} gefunden.`;
        return;
      }
      const invalid = cells.findIndex((cell) => parseNumber(cell) === null);
      if (invalid >= 0) {
        setupError = `Zeile ${lineIndex + 1}, Spalte ${invalid + 1}: ungültige Zahl.`;
        return;
      }
      rows.push(cells);
    }

    rememberSetupUndo('Punkte eingefügt');
    pointsDraft = rows;
    pasteText = '';
    setupAttempted = false;
    clearSetupError();
  }

  async function startInitialization() {
    setupAttempted = true;
    clearSetupError();

    if (pointsDraft.length === 0) {
      setupErrorTarget = 'points';
      setupError = 'Füge mindestens einen Datenpunkt hinzu.';
      return;
    }

    if (draftHasInvalid) {
      const row = pointsDraft.findIndex((values) => values.some((value) => parseNumber(value) === null));
      const dimensionIndex = pointsDraft[row].findIndex((value) => parseNumber(value) === null);
      setupErrorTarget = 'points';
      setupErrorField = { row, dimensionIndex };
      setupError = `P${row + 1}: Bitte eine gültige Zahl eintragen.`;
      await focusInvalidSetupField(row, dimensionIndex);
      return;
    }

    if (!validK) {
      setupErrorTarget = 'k';
      setupError = points.length === 1 ? 'Bei einem Punkt muss k = 1 sein.' : `k muss eine ganze Zahl von 1 bis ${points.length} sein.`;
      await tick();
      focusElement('k-value');
      return;
    }

    resetRunState();
    stage = 'init';
    setupUndo = null;
    applyInit('first');
    await tick();
    focusElement('start-iterations', 'nearest');
  }

  function applyInit(method: InitInfo['method']) {
    if (method === 'first') {
      initIndices = Array.from({ length: k }, (_, index) => index);
      centers = points.slice(0, k).map((point) => [...point]);
    } else if (method === 'random') {
      initIndices = sampleIndices(k, points.length);
      centers = initIndices.map((index) => [...points[index]]);
    } else if (method === 'between') {
      initIndices = null;
      centers = randomCentersBetween(points, k);
    } else {
      initIndices = null;
    }
    centerDraft = centers.map((row) => row.map(formatInputNumber));
    initMethod = method;
    centerErrorIndex = null;
  }

  function updateCenter(index: number, dimensionIndex: number, raw: string) {
    centerDraft[index][dimensionIndex] = raw;
    const parsed = parseNumber(raw);
    if (parsed !== null) centers[index][dimensionIndex] = parsed;
    initMethod = 'manual';
    initIndices = null;
    centerErrorIndex = null;
  }

  function moveCenter(index: number, point: Point) {
    if (stage !== 'init') return;
    if (!point.every(isCoordinate)) return;
    centers[index] = point;
    centerDraft[index] = point.map(formatInputNumber);
    initMethod = 'manual';
    initIndices = null;
    centerErrorIndex = null;
  }

  function startIterations() {
    if (stage !== 'init') return;

    for (const [index, row] of centerDraft.entries()) {
      const invalid = row.findIndex((value) => parseNumber(value) === null);
      if (invalid >= 0) {
        centerErrorIndex = index;
        void tick().then(() => focusElement(`center-${index}-${invalid}`));
        return;
      }
    }

    startCenters = cloneCenters(centers);
    resetRunState();
    stage = 'run';
    void tick().then(() => focusElement('primary-action', 'nearest'));
  }

  function doAssign() {
    if (stage !== 'run' || pending) return;
    pending = assignPoints(points, centers, iteration);
  }

  function doUpdate() {
    if (!pending) return;

    const current = pending;
    const update = computeUpdate(points, centers, current.assignments);
    const movedCount = countChangedAssignments(latest?.assignment.assignments ?? null, current.assignments);
    const record: IterationRecord = {
      number: current.iteration,
      centersBefore: current.centers,
      assignment: current,
      update,
      movedCount,
    };

    history = [...history, record];
    centers = update.newCenters;
    pending = null;

    if (converged || limitReached) stage = 'done';
  }

  function restartInitialization() {
    resetRunState();
    stage = 'init';
    startCenters = [];
    applyInit('first');
  }

  function resetToSetup() {
    resetRunState();
    centerDraft = [];
    centers = [];
    startCenters = [];
    initMethod = 'first';
    initIndices = null;
    stage = 'setup';
    setupAttempted = false;
    clearSetupError();
    setupUndo = null;
  }

  function goToStart(event: MouseEvent) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (stage !== 'setup') {
      const proceed = window.confirm(
        'Zum Start zurückkehren? Der aktuelle Lauf wird verworfen. Die Datenpunkte bleiben erhalten.',
      );
      if (!proceed) return;
    }
    resetToSetup();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
</script>

<svelte:head>
  <title>K-Means-Werkstatt · Schritt für Schritt</title>
  <meta
    name="description"
    content="K-Means interaktiv üben: Datenpunkte eingeben, Startmittelpunkte setzen und jede Zuordnung sowie Mittelpunktberechnung nachvollziehen."
  />
</svelte:head>

<svelte:window onkeydown={handleShortcut} />

<div class="app-shell">
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand">
        <a class="brand-link" href="./" aria-label="Zum Start der K-Means-Werkstatt" onclick={goToStart}>
          <h1>K-Means-Werkstatt</h1>
          <p class="brand-sub">Daten, Startwerte und jede Iteration nachvollziehen.</p>
        </a>
      </div>

      <nav class="phase-nav" aria-label="Fortschritt">
        <ol>
          <li class:active={currentStep === 1} aria-current={currentStep === 1 ? 'step' : undefined}>
            <span class="phase-number">1</span> Daten
          </li>
          <li class:active={currentStep === 2} aria-current={currentStep === 2 ? 'step' : undefined}>
            <span class="phase-number">2</span> Start
          </li>
          <li class:active={currentStep === 3} aria-current={currentStep === 3 ? 'step' : undefined}>
            <span class="phase-number">3</span> Rechnen
          </li>
          <li class:active={currentStep === 4} aria-current={currentStep === 4 ? 'step' : undefined}>
            <span class="phase-number">4</span> Ergebnis
          </li>
        </ol>
      </nav>

      <button class="help-trigger" type="button" onclick={openHelp} aria-haspopup="dialog">Hilfe</button>
      {#if stage === 'run' || stage === 'done'}
        <button class="btn btn--topbar" type="button" onclick={requestEditData}>Daten bearbeiten</button>
      {/if}
    </div>
  </header>

  <main class="workspace">
    <aside class="rail" aria-label="Eingaben und nächste Schritte">
      <div class="rail-body">
      {#if stage === 'setup'}
        <section class="rail-section">
          <div class="section-head">
            <h2>Datenpunkte</h2>
            <span class="section-count">{pointsDraft.length}</span>
          </div>

          <label class="field-label" for="dimension">Dimension</label>
          <select
            id="dimension"
            class="select"
            value={dimension}
            onchange={(event) => changeDimension(Number(event.currentTarget.value), event.currentTarget)}
          >
            {#each DIMENSIONS as value}
              <option value={value}>{dimensionLabel(value)}</option>
            {/each}
          </select>

          {#if dimension > 1}
            <div class="points-head" style={`--dims: ${dimension}`}>
              <span>Punkt</span>
              {#each Array.from({ length: dimension }, (_, index) => index) as dimensionIndex}
                <span class="coord-head">{axisLabel(dimensionIndex)}</span>
              {/each}
            </div>
          {/if}

          <div class="points-list" class:points-list--1d={dimension === 1}>
            {#each pointsDraft as row, rowIndex (rowIndex)}
              <div class="point-row" style={`--dims: ${dimension}`}>
                <span class="point-id">P{rowIndex + 1}</span>
                {#each row as value, dimensionIndex}
                  <input
                    id={`point-${rowIndex}-${dimensionIndex}`}
                    class="coord-input"
                    type="text"
                    inputmode="decimal"
                    autocomplete="off"
                    spellcheck="false"
                    bind:value={pointsDraft[rowIndex][dimensionIndex]}
                    oninput={clearSetupError}
                    aria-label={`P${rowIndex + 1}, ${dimension === 1 ? 'x' : axisLabel(dimensionIndex)}`}
                    aria-invalid={setupAttempted && parseNumber(value) === null}
                    aria-describedby={setupErrorField?.row === rowIndex && setupErrorField.dimensionIndex === dimensionIndex ? 'setup-error' : undefined}
                  />
                {/each}
                <button
                  class="icon-btn"
                  type="button"
                  aria-label={`P${rowIndex + 1} entfernen`}
                  title={`P${rowIndex + 1} entfernen`}
                  onclick={() => removePoint(rowIndex)}
                >
                  ×
                </button>
              </div>
              {#if setupErrorTarget === 'points' && setupErrorField?.row === rowIndex}
                <p class="field-error setup-row-error" id="setup-error" role="alert">{setupError}</p>
              {/if}
            {/each}
          </div>

          {#if pointsDraft.length === 0}
            <p class="empty-note">Noch keine Punkte.</p>
          {/if}

          {#if setupErrorTarget === 'points' && !setupErrorField}
            <p class="field-error setup-row-error" id="setup-error" role="alert">{setupError}</p>
          {/if}

          <div class="inline-actions">
            <button class="btn btn--text" type="button" onclick={addPoint}>Punkt hinzufügen</button>
            <button class="btn btn--text" type="button" onclick={loadExample}>Beispieldaten</button>
          </div>

          {#if setupUndo}
            <div class="undo-bar" role="status">
              <span>{setupUndo.message}</span>
              <button class="btn btn--text" type="button" onclick={undoSetup}>Rückgängig</button>
            </div>
          {/if}
        </section>

        <section class="rail-section">
          <h2>Clusterzahl k</h2>
          <div class="k-row">
            <label class="field-label" for="k-value">k</label>
            <input
              id="k-value"
              class="text-input k-input"
              type="text"
              inputmode="numeric"
              autocomplete="off"
              bind:value={kDraft}
              oninput={clearSetupError}
              aria-invalid={setupAttempted && !validK}
              aria-describedby={setupErrorTarget === 'k' ? 'setup-error' : undefined}
            />
            {#if pointsDraft.length > 0}
              <span class="k-range">{pointsDraft.length === 1 ? 'nur 1' : `1 bis ${pointsDraft.length}`}</span>
            {/if}
          </div>
          {#if setupErrorTarget === 'k'}
            <p class="field-error" id="setup-error" role="alert">{setupError}</p>
          {/if}
          <details class="paste-panel">
            <summary>Punkte aus Text einfügen</summary>
            <label class="field-label" for="paste-points">
              Ein Punkt pro Zeile.{#if dimension > 1} Trenne die Koordinaten mit Semikolon, Tab oder Leerzeichen.{/if}
            </label>
            <textarea
              id="paste-points"
              class="paste-area"
              bind:value={pasteText}
              rows="3"
              placeholder={exampleDrafts(dimension).slice(0, 3).map((row) => row.join('; ')).join('\n')}
            ></textarea>
            <button class="btn btn--quiet" type="button" onclick={applyPaste}>Punkte ersetzen</button>
          </details>
        </section>
      {:else}
        {#if stage === 'init'}
          <section class="rail-section">
            <div class="section-head">
              <h2>Mittelpunkte</h2>
              {#if initMethod === 'manual'}<span class="manual-badge">manuell angepasst</span>{/if}
            </div>
            <fieldset class="seg">
              <legend>Startstrategie</legend>
              <input
                type="radio"
                name="init-method"
                id="init-first"
                checked={initMethod === 'first'}
                onchange={() => applyInit('first')}
              />
              <label for="init-first">Erste k</label>
              <input
                type="radio"
                name="init-method"
                id="init-random"
                checked={initMethod === 'random'}
                onchange={() => applyInit('random')}
              />
              <label for="init-random">Zufällige Punkte</label>
              <input
                type="radio"
                name="init-method"
                id="init-between"
                checked={initMethod === 'between'}
                onchange={() => applyInit('between')}
              />
              <label for="init-between">Zufällig im Bereich</label>
              <input
                type="radio"
                name="init-method"
                id="init-manual"
                checked={initMethod === 'manual'}
                onchange={() => applyInit('manual')}
              />
              <label for="init-manual">Selbst gewählt</label>
            </fieldset>

            {#if initMethod === 'random' || initMethod === 'between'}
              <button class="btn btn--text" type="button" onclick={() => applyInit(initMethod)}>
                Neu ziehen
              </button>
            {/if}

            <div class="center-list">
              {#each centerDraft as center, centerIndex (centerIndex)}
                <div class="center-row" style={`--cluster: ${clusterColor(centerIndex)}`}>
                  <span class="cluster-swatch" aria-hidden="true"></span>
                  <span class="center-id">C{centerIndex + 1}</span>
                  <div class="center-inputs">
                    {#each center as value, dimensionIndex}
                      <input
                        id={`center-${centerIndex}-${dimensionIndex}`}
                        class="coord-input center-input"
                        type="text"
                        inputmode="decimal"
                        autocomplete="off"
                        spellcheck="false"
                        value={value}
                        aria-invalid={parseNumber(value) === null}
                        aria-label={`C${centerIndex + 1}, ${dimension === 1 ? 'x' : axisLabel(dimensionIndex)}`}
                        aria-describedby={centerErrorIndex === centerIndex ? `center-error-${centerIndex}` : undefined}
                        oninput={(event) => updateCenter(centerIndex, dimensionIndex, event.currentTarget.value)}
                      />
                    {/each}
                  </div>
                  {#if initIndices?.[centerIndex] !== undefined}
                    <span class="center-origin">P{initIndices[centerIndex] + 1}</span>
                  {/if}
                </div>
                {#if centerErrorIndex === centerIndex}
                  <p class="field-error center-inline-error" id={`center-error-${centerIndex}`} role="alert">{centerError}</p>
                {/if}
              {/each}
            </div>
          </section>

          <div class="rail-actions">
            <button class="btn btn--text btn--block" type="button" onclick={requestRestartInitialization}>
              Startwerte zurücksetzen
            </button>
          </div>
        {:else if stage === 'run' || stage === 'done'}
          <section class="rail-section">
            <div class="iteration-status">
              {#if stage === 'done'}
                <span class="status-label">Abgeschlossen nach</span>
                <strong class="status-number">{history.length}</strong>
                <span class="status-of">{history.length === 1 ? 'Iteration' : 'Iterationen'}</span>
              {:else if pending}
                <span class="status-label">Aktuelle Iteration:</span>
                <strong class="status-number">{pending.iteration}</strong>
                <span class="status-of">Zuordnung berechnet</span>
              {:else}
                <span class="status-label">Aktuelle Iteration:</span>
                <strong class="status-number">{iteration}</strong>
              {/if}
            </div>

            {#if stage === 'run'}
              <ol class="step-track">
                <li class:done={pending !== null} class:active={pending === null}>
                  <span class="step-marker">1</span> Punkte zuordnen
                </li>
                <li class:active={pending !== null}>
                  <span class="step-marker">2</span> Mittelpunkte berechnen
                </li>
              </ol>
            {/if}
          </section>
        {/if}
      {/if}
      </div>

      <div class="action-dock" role="region" aria-label="Nächster Schritt">
        <div class="action-dock-inner">
          {#if dockAlert}
            <div class="action-dock-copy">
              <strong class="dock-alert">{dockAlert}</strong>
            </div>
          {/if}
          <div class="action-dock-controls">
            {#if canGoBack}
              <button class="btn btn--quiet action-dock-back" type="button" onclick={backAction}>
                {backLabel}
              </button>
            {/if}
            <button
              id={stage === 'init' ? 'start-iterations' : stage === 'run' ? 'primary-action' : undefined}
              class="btn btn--primary action-dock-primary"
              type="button"
              onclick={primaryAction}
              aria-keyshortcuts="Alt+Enter"
              title="Alt+Enter"
            >
              {primaryLabel}
            </button>
          </div>
        </div>
      </div>
    </aside>

    <div class="stage-column">
      <section class="panel plot-panel" aria-labelledby="plot-title">
        <header class="panel-head">
          <div>
            <h2 id="plot-title">{chartTitle}</h2>
            {#if stage === 'init' && dimension <= 2}
              <p class="panel-sub">Ziehe die Rauten oder gib die Koordinaten ein.</p>
            {/if}
          </div>
          {#if dimension <= 2 && plotCenters.length > 0}
            <label class="check-control">
              <input type="checkbox" bind:checked={showRegions} />
              Cluster-Regionen
            </label>
          {/if}
        </header>

        {#if staleAssignments && latest}
          <div class="plot-state" role="status">
            <strong>Zuordnung aus Iteration {latest.number}.</strong>
            <span>{limitReached ? 'Die Mittelpunkte haben sich zuletzt noch verschoben.' : 'Die neuen Mittelpunkte gelten für die nächste Zuordnung.'}</span>
          </div>
        {/if}

        {#if stage === 'setup' && points.length === 0}
          <p class="plot-empty">
            {draftHasInvalid ? 'Für die Vorschau fehlen gültige Koordinaten.' : 'Füge einen Datenpunkt hinzu.'}
          </p>
        {:else if dimension <= 2}
          <div class="plot-body">
            <Plot
              dimension={dimension}
              {points}
              centers={plotCenters}
              regionCenters={regionCenters}
              assignments={plotAssignments}
              editable={plotEditable}
              showRegions={showRegions}
              ghostCenters={ghostCenters}
              ghostLabel={ghostLabel}
              showConnections={showConnections}
              onCenterMove={moveCenter}
            />
          </div>

          {#if plotCenters.length > 0}
            <div class="cluster-legend" aria-label="Clusterübersicht">
              {#each plotCenters as center, centerIndex (centerIndex)}
                <div class="legend-item" style={`--cluster: ${clusterColor(centerIndex)}`}>
                  <span class="legend-swatch" aria-hidden="true"></span>
                  <span class="legend-name">C{centerIndex + 1}</span>
                  <span class="legend-coord">{formatCoord(center)}</span>
                  <span class="legend-count">
                    {plotAssignments ? `${memberCounts[centerIndex]} ${memberCounts[centerIndex] === 1 ? 'Punkt' : 'Punkte'}` : 'Startwert'}
                  </span>
                  {#if plotAssignments}
                    <span class="legend-members">
                      <span class="legend-members-label">
                        {staleAssignments ? `Punkte (Iteration ${latest?.number}):` : 'Punkte:'}
                      </span>
                      {#if plotMembers[centerIndex].length === 0}
                        keine
                      {:else}
                        {#each plotMembers[centerIndex] as pointIndex, memberIndex}
                          <span class="legend-point">P{pointIndex + 1}</span>{#if memberIndex < plotMembers[centerIndex].length - 1}<span class="legend-separator">,&#160;</span>{/if}
                        {/each}
                      {/if}
                    </span>
                  {/if}
                </div>
              {/each}
            </div>
          {/if}
        {:else}
          <div class="vector-view">
            <div class="vector-columns">
              <section>
                <h3>Datenpunkte</h3>
                <ol class="vector-list">
                  {#each points as point, pointIndex}
                    <li><span class="vector-name">P{pointIndex + 1}</span> <span class="mono">{formatCoord(point)}</span></li>
                  {/each}
                </ol>
              </section>
              {#if plotCenters.length > 0}
                <section>
                  <h3>Mittelpunkte</h3>
                  <ol class="vector-list">
                    {#each plotCenters as center, centerIndex}
                      <li>
                        <span class="vector-name" style={`--cluster: ${clusterColor(centerIndex)}`}>C{centerIndex + 1}</span>
                        <span class="mono">{formatCoord(center)}</span>
                      </li>
                    {/each}
                  </ol>
                </section>
              {/if}
            </div>
          </div>
        {/if}
      </section>

      {#if stage !== 'setup'}
        <Protocol
          {stage}
          {points}
          init={initInfo}
          {pending}
          {history}
          {converged}
          {limitReached}
        />
      {/if}
    </div>
  </main>

  <dialog bind:this={helpDialog} class="help-dialog" aria-labelledby="help-title">
    <div class="help-head">
      <h2 id="help-title">Kurze Begriffshilfe</h2>
      <button class="icon-btn" type="button" aria-label="Hilfe schließen" onclick={closeHelp}>×</button>
    </div>
    <dl class="help-list">
      <dt>K-Means</dt>
      <dd>Ein Verfahren, das Datenpunkte in k Gruppen einteilt und die Gruppen über ihre Mittelpunkte beschreibt.</dd>
      <dt>Cluster</dt>
      <dd>Eine Gruppe von Punkten, die demselben Mittelpunkt am nächsten liegen.</dd>
      <dt>Mittelpunkt</dt>
      <dd>Der Mittelwert aller Punkte eines Clusters, Koordinate für Koordinate.</dd>
      <dt>Startwerte</dt>
      <dd>Die Mittelpunkte vor der ersten Zuordnung. Sie beeinflussen, wie K-Means die Cluster bildet.</dd>
      <dt>Iteration</dt>
      <dd>Ein Durchlauf aus Zuordnung und Neuberechnung der Mittelpunkte.</dd>
      <dt>Konvergenz</dt>
      <dd>Die Mittelpunkte ändern sich nicht mehr. Dann ist die Zuordnung stabil und der Lauf endet.</dd>
      <dt>k</dt>
      <dd>Die gewünschte Anzahl der Cluster. k kann höchstens so groß wie die Anzahl der Datenpunkte sein.</dd>
    </dl>
    <button class="btn btn--quiet" type="button" onclick={closeHelp}>Schließen</button>
  </dialog>
</div>

<style>
  .app-shell {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
  }

  .topbar {
    background: var(--color-ink);
    color: var(--color-sheet);
    border-bottom: var(--rule-bar) solid var(--color-accent);
  }

  .topbar-inner {
    width: 100%;
    max-width: var(--container);
    margin-inline: auto;
    padding: var(--space-sm) var(--gutter);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-sm) var(--space-lg);
    min-height: 76px;
  }

  .brand {
    flex: 1 1 15rem;
    min-width: 0;
  }

  .brand-link {
    display: block;
    color: inherit;
    text-decoration: none;
  }

  .brand-link h1 {
    display: inline-block;
  }

  .brand-link:hover h1 {
    text-decoration: underline;
    text-decoration-color: var(--color-accent);
    text-decoration-thickness: 1px;
    text-underline-offset: 0.14em;
  }

  .brand-link:focus-visible {
    outline: 2px solid var(--color-sheet);
    outline-offset: var(--space-2xs);
  }

  h1 {
    max-width: none;
    font-size: var(--text-display-s);
    line-height: 1.05;
    color: var(--color-sheet);
    letter-spacing: -0.025em;
  }

  .brand-sub {
    margin-top: var(--space-3xs);
    color: color-mix(in oklab, var(--color-sheet) 72%, transparent);
    font-size: var(--text-xs);
    max-width: 48ch;
  }

  .phase-nav ol {
    display: flex;
    align-items: center;
    gap: var(--space-md);
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--text-xs);
    color: color-mix(in oklab, var(--color-sheet) 78%, transparent);
    white-space: nowrap;
  }

  .phase-nav li {
    display: inline-flex;
    align-items: baseline;
    gap: var(--space-2xs);
    padding-bottom: var(--space-3xs);
    border-bottom: var(--rule-bar) solid transparent;
  }

  .phase-nav li.active {
    color: var(--color-sheet);
    border-bottom-color: var(--color-accent);
  }

  .phase-number {
    font-family: var(--font-outlier);
    font-size: 12px;
    color: color-mix(in oklab, var(--color-sheet) 70%, transparent);
  }

  .phase-nav li.active .phase-number {
    color: var(--color-sheet);
  }

  .help-trigger {
    min-height: 32px;
    padding: 0 var(--space-2xs);
    border: 0;
    background: transparent;
    color: color-mix(in oklab, var(--color-sheet) 72%, transparent);
    font-family: var(--font-body);
    font-size: var(--text-sm);
    text-decoration: underline;
    text-decoration-color: var(--color-accent);
    text-underline-offset: 0.16em;
    cursor: pointer;
  }

  .help-trigger:hover {
    color: var(--color-sheet);
    text-decoration-thickness: 2px;
  }

  .help-trigger:focus-visible {
    outline: 2px solid var(--color-sheet);
    outline-offset: 2px;
  }

  .workspace {
    width: 100%;
    max-width: var(--container);
    margin-inline: auto;
    padding: var(--space-lg) var(--gutter) var(--space-2xl);
    display: grid;
    grid-template-columns: 21rem minmax(0, 1fr);
    align-items: start;
    gap: var(--gap-columns);
  }

  .rail {
    position: sticky;
    top: var(--space-md);
    display: flex;
    flex-direction: column;
    max-height: calc(100dvh - var(--space-xl));
    overflow: hidden;
    background: var(--color-paper-2);
    border-top: var(--rule-bar) solid var(--color-rule-2);
  }

  .rail-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: var(--space-md) var(--space-lg) var(--space-lg);
    scrollbar-width: thin;
  }

  .rail-section {
    padding-bottom: var(--space-md);
    border-bottom: var(--rule-hair) solid var(--color-rule);
  }

  .rail-section + .rail-section {
    padding-top: var(--space-md);
  }

  .section-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-xs);
    margin-bottom: var(--space-xs);
  }

  h2 {
    font-size: var(--text-section);
    line-height: 1.15;
  }

  h3 {
    font-size: var(--text-title);
    line-height: 1.25;
  }

  .section-count {
    font-family: var(--font-outlier);
    font-size: var(--text-xs);
    color: var(--color-muted);
    font-variant-numeric: tabular-nums;
  }

  .field-label {
    display: block;
    margin-bottom: var(--space-2xs);
    font-family: var(--font-body);
    font-size: var(--text-xs);
    font-weight: 500;
    color: var(--color-muted);
  }

  .select,
  .text-input,
  .coord-input,
  .center-input {
    min-width: 0;
    height: 40px;
    border: 1px solid var(--color-muted);
    border-radius: var(--radius-pill);
    background: var(--color-sheet);
    color: var(--color-ink);
    font-family: var(--font-outlier);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
    outline: 2px solid transparent;
    outline-offset: -3px;
    transition:
      background-color var(--dur-micro) var(--ease-out),
      border-color var(--dur-micro) var(--ease-out);
  }

  .select {
    width: 100%;
    padding: 0 var(--space-xs);
    font-family: var(--font-body);
    font-size: var(--text-sm);
    margin-bottom: var(--space-2xs);
  }

  .text-input {
    padding: 0 var(--space-xs);
  }

  .select:hover,
  .text-input:hover,
  .coord-input:hover,
  .center-input:hover {
    background: color-mix(in oklab, var(--color-paper-3) 25%, var(--color-sheet));
  }

  .select:focus-visible,
  .text-input:focus-visible,
  .coord-input:focus-visible,
  .center-input:focus-visible {
    outline-color: var(--color-focus);
    border-color: var(--color-ink-2);
  }

  .text-input[aria-invalid="true"],
  .coord-input[aria-invalid="true"] {
    border-color: var(--color-error);
  }

  .points-head,
  .point-row {
    display: grid;
    grid-template-columns: 2.15rem repeat(var(--dims), minmax(0, 1fr)) 2rem;
    gap: var(--space-2xs);
    align-items: center;
  }

  .points-head {
    margin-top: var(--space-sm);
    padding: 0 var(--space-3xs) var(--space-2xs);
    border-bottom: var(--rule-hair) solid var(--color-rule);
    font-size: 12px;
    color: var(--color-muted);
    font-family: var(--font-outlier);
  }

  .coord-head {
    text-align: center;
  }

  .points-list {
    max-height: 18rem;
    overflow-y: auto;
    overflow-x: hidden;
    scrollbar-gutter: stable;
    scrollbar-width: auto;
    scrollbar-color: var(--color-muted) var(--color-paper-3);
  }

  .points-list::-webkit-scrollbar {
    width: 10px;
  }

  .points-list::-webkit-scrollbar-track {
    background: var(--color-paper-3);
  }

  .points-list::-webkit-scrollbar-thumb {
    background: var(--color-muted);
    border: 2px solid var(--color-paper-3);
  }

  .point-row {
    padding: var(--space-2xs) 0;
    border-bottom: var(--rule-hair) solid var(--color-rule);
  }

  .point-id {
    font-family: var(--font-outlier);
    font-size: 12px;
    color: var(--color-muted);
    font-variant-numeric: tabular-nums;
  }

  .coord-input {
    width: 100%;
    padding: 0 var(--space-2xs);
    text-align: right;
    font-size: var(--text-xs);
  }

  .icon-btn {
    position: relative;
    display: inline-grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-muted);
    font-family: var(--font-outlier);
    font-size: var(--text-md);
    line-height: 1;
    cursor: pointer;
    transition:
      background-color var(--dur-micro) var(--ease-out),
      color var(--dur-micro) var(--ease-out);
  }

  .icon-btn::before {
    content: "";
    position: absolute;
    inset: -6px;
  }

  .icon-btn:hover {
    background: var(--color-sheet);
    color: var(--color-ink);
  }

  .icon-btn:active {
    transform: translateY(1px);
  }

  .icon-btn:focus-visible {
    outline: 2px solid var(--color-focus);
    outline-offset: 2px;
  }

  .inline-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-md);
    margin-top: var(--space-xs);
  }

  .k-row {
    display: flex;
    align-items: center;
    gap: var(--space-xs);
  }

  .k-row .field-label {
    margin: 0;
  }

  .k-input {
    width: 4rem;
    text-align: right;
  }

  .k-range {
    font-family: var(--font-outlier);
    font-size: 12px;
    color: var(--color-muted);
    font-variant-numeric: tabular-nums;
  }

  .rail-actions {
    padding-top: var(--space-md);
  }

  .rail-section + .rail-actions {
    padding-top: var(--space-md);
  }

  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 40px;
    padding: 0 var(--space-md);
    border: 1px solid var(--color-ink);
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-ink);
    font-family: var(--font-display);
    font-size: var(--text-sm);
    font-weight: 500;
    line-height: 1.15;
    white-space: nowrap;
    text-decoration: none;
    cursor: pointer;
    transition:
      background-color var(--dur-micro) var(--ease-out),
      border-color var(--dur-micro) var(--ease-out),
      color var(--dur-micro) var(--ease-out),
      transform var(--dur-micro) var(--ease-out);
  }

  .btn:hover {
    background: var(--color-sheet);
  }

  .btn:active {
    transform: translateY(1px);
  }

  .btn:focus-visible {
    outline: 2px solid var(--color-focus);
    outline-offset: 2px;
  }

  .btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
    transform: none;
  }

  .btn--primary {
    background: var(--color-accent);
    border-color: var(--color-accent);
    color: var(--color-accent-ink);
  }

  .btn--primary:hover {
    background: var(--color-accent-2);
    border-color: var(--color-accent-2);
  }

  .btn--quiet {
    border-color: var(--color-rule-2);
    color: var(--color-ink-2);
  }

  .btn--quiet:hover {
    background: var(--color-sheet);
  }

  .btn--text {
    position: relative;
    min-height: 36px;
    padding: 0;
    border-color: transparent;
    color: var(--color-ink-2);
    font-size: var(--text-sm);
    text-decoration: underline;
    text-decoration-color: var(--color-accent);
    text-decoration-thickness: 1px;
    text-underline-offset: 0.16em;
  }

  .btn--text::before {
    content: "";
    position: absolute;
    inset: -4px 0;
  }

  .btn--text:hover {
    background: transparent;
    color: var(--color-ink);
    text-decoration-thickness: 2px;
  }

  .btn--block {
    width: 100%;
  }

  .btn--topbar {
    min-height: 36px;
    border-color: color-mix(in oklab, var(--color-sheet) 38%, transparent);
    color: var(--color-sheet);
    font-size: var(--text-sm);
  }

  .btn--topbar:hover {
    background: color-mix(in oklab, var(--color-sheet) 10%, transparent);
  }

  .btn--topbar:focus-visible {
    outline-color: var(--color-sheet);
  }

  .field-error {
    margin-top: var(--space-xs);
    padding-left: var(--space-xs);
    border-left: 2px solid var(--color-error);
    color: var(--color-error-ink);
    font-size: var(--text-xs);
    line-height: 1.4;
  }

  .center-inline-error {
    margin: 0 0 var(--space-2xs) 1.9rem;
  }

  .setup-row-error {
    grid-column: 1 / -1;
    margin-top: var(--space-2xs);
  }

  .seg {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 2px;
    margin: var(--space-2xs) 0 0;
    padding: 0;
    border: 0;
  }

  .seg legend {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .seg input {
    position: absolute;
    opacity: 0;
    width: 1px;
    height: 1px;
  }

  .seg label {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 40px;
    padding: var(--space-3xs) var(--space-xs);
    border: 1px solid var(--color-rule);
    background: transparent;
    color: var(--color-ink-2);
    font-family: var(--font-display);
    font-size: var(--text-xs);
    line-height: 1.2;
    text-align: center;
    cursor: pointer;
    transition:
      background-color var(--dur-micro) var(--ease-out),
      color var(--dur-micro) var(--ease-out);
  }

  .seg label:first-of-type {
    border-radius: var(--radius-pill) 0 0 var(--radius-pill);
  }

  .seg label:nth-of-type(2) {
    border-radius: 0 var(--radius-pill) var(--radius-pill) 0;
  }

  .seg label:nth-of-type(3) {
    border-radius: var(--radius-pill) 0 0 var(--radius-pill);
  }

  .seg label:last-of-type {
    border-radius: 0 var(--radius-pill) var(--radius-pill) 0;
  }

  .seg input:checked + label {
    background: var(--color-ink);
    border-color: var(--color-ink);
    color: var(--color-sheet);
  }

  .seg input:focus-visible + label {
    outline: 2px solid var(--color-focus);
    outline-offset: 2px;
  }

  .seg label:hover {
    background: color-mix(in oklab, var(--color-paper-3) 30%, transparent);
    color: var(--color-ink);
  }

  .center-list {
    display: grid;
    gap: var(--space-2xs);
    margin-top: var(--space-sm);
  }

  .center-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2xs);
    padding: var(--space-2xs) 0;
    border-top: var(--rule-hair) solid var(--color-rule);
  }

  .cluster-swatch,
  .legend-swatch {
    width: 9px;
    height: 9px;
    flex: 0 0 auto;
    background: var(--cluster);
    border-radius: 1px;
  }

  .center-id {
    width: 1.7rem;
    font-family: var(--font-outlier);
    font-size: 12px;
    font-weight: 500;
    color: var(--color-ink-2);
  }

  .center-inputs {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3xs);
    flex: 1 1 auto;
    min-width: 0;
  }

  .center-input {
    width: 3.8rem;
    padding: 0 var(--space-2xs);
    text-align: right;
  }

  .center-origin {
    font-family: var(--font-outlier);
    font-size: 12px;
    color: var(--color-muted);
  }

  .iteration-status {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-2xs) var(--space-xs);
    padding-bottom: var(--space-sm);
    border-bottom: var(--rule-hair) solid var(--color-rule);
  }

  .status-label,
  .status-of {
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

  .status-number {
    font-family: var(--font-outlier);
    font-size: var(--text-2xl);
    font-weight: 500;
    line-height: 1;
    color: var(--color-ink);
    font-variant-numeric: tabular-nums;
  }

  .step-track {
    list-style: none;
    margin: var(--space-md) 0 0;
    padding: 0;
    display: grid;
    gap: var(--space-xs);
  }

  .step-track li {
    display: flex;
    align-items: center;
    gap: var(--space-xs);
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

  .step-marker {
    display: inline-grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border: 1px solid var(--color-rule);
    border-radius: 50%;
    font-family: var(--font-outlier);
    font-size: 12px;
    color: var(--color-muted);
  }

  .step-track li.active {
    color: var(--color-ink);
    font-weight: 500;
  }

  .step-track li.active .step-marker {
    border-color: var(--color-accent);
    background: var(--color-accent);
    color: var(--color-accent-ink);
  }

  .step-track li.done .step-marker {
    border-color: var(--color-ink);
    color: var(--color-ink);
  }

  .stage-column {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-lg);
    min-width: 0;
  }

  .panel {
    background: var(--color-sheet);
    border-top: var(--rule-bar) solid var(--color-ink);
    padding: var(--space-lg);
    min-width: 0;
  }

  .panel-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-sm);
    padding-bottom: var(--space-sm);
    border-bottom: var(--rule-hair) solid var(--color-rule);
  }

  .panel-sub {
    margin-top: var(--space-3xs);
    font-size: var(--text-sm);
    color: var(--color-muted);
  }

  .plot-body {
    padding-top: var(--space-sm);
    min-height: 18rem;
  }

  .plot-empty {
    margin-top: var(--space-sm);
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

  .check-control {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2xs);
    font-size: var(--text-xs);
    color: var(--color-muted);
    cursor: pointer;
  }

  .check-control input {
    width: 17px;
    height: 17px;
    accent-color: var(--color-accent);
    cursor: pointer;
  }

  .cluster-legend {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(10.5rem, 1fr));
    border-top: var(--rule-hair) solid var(--color-rule);
    margin-top: var(--space-sm);
  }

  .legend-item {
    display: grid;
    grid-template-columns: 10px auto 1fr auto;
    align-items: baseline;
    gap: var(--space-2xs) var(--space-xs);
    padding: var(--space-xs) var(--space-sm) var(--space-xs) 0;
    border-bottom: var(--rule-hair) solid var(--color-rule);
    font-size: var(--text-xs);
    min-width: 0;
  }

  .legend-name {
    font-weight: 500;
    color: var(--color-ink);
  }

  .legend-coord {
    font-family: var(--font-outlier);
    font-size: 12px;
    color: var(--color-ink-2);
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }

  .legend-count {
    font-size: 12px;
    color: var(--color-muted);
    white-space: nowrap;
  }

  .legend-members {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 2px;
    padding-top: var(--space-3xs);
    font-family: var(--font-outlier);
    font-size: 12px;
    line-height: 1.45;
    color: var(--color-ink-2);
    overflow-wrap: normal;
  }

  .legend-members-label {
    margin-right: var(--space-3xs);
    font-family: var(--font-body);
    color: var(--color-muted);
  }

  .legend-point {
    white-space: nowrap;
  }

  .legend-separator {
    white-space: pre;
  }

  .plot-state {
    display: grid;
    gap: var(--space-2xs);
    margin-top: var(--space-sm);
    padding: var(--space-xs) var(--space-sm);
    background: color-mix(in oklab, var(--color-accent) 5%, var(--color-sheet));
    border-top: var(--rule-hair) solid var(--color-rule);
    border-bottom: var(--rule-hair) solid var(--color-rule);
    font-size: var(--text-xs);
    line-height: 1.45;
    color: var(--color-ink-2);
  }

  .plot-state strong {
    color: var(--color-ink);
  }

  .vector-view {
    padding-top: var(--space-sm);
  }

  .vector-columns {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-xl);
    margin-top: var(--space-md);
  }

  .vector-columns h3 {
    font-size: var(--text-sm);
    padding-bottom: var(--space-2xs);
    border-bottom: var(--rule-hair) solid var(--color-rule);
  }

  .vector-list {
    list-style: none;
    padding: 0;
    margin: var(--space-xs) 0 0;
    display: grid;
    gap: var(--space-2xs);
    font-size: var(--text-xs);
  }

  .vector-list li {
    display: flex;
    align-items: baseline;
    gap: var(--space-sm);
    padding-bottom: var(--space-2xs);
    border-bottom: var(--rule-hair) solid var(--color-rule);
  }

  .vector-name {
    min-width: 2rem;
    font-family: var(--font-outlier);
    font-size: 12px;
    color: var(--color-ink-2);
  }

  .mono {
    font-family: var(--font-outlier);
    font-variant-numeric: tabular-nums;
    color: var(--color-ink);
  }

  .empty-note {
    padding: var(--space-sm) 0;
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

  .manual-badge {
    padding: 1px var(--space-2xs);
    border: 1px solid var(--color-rule);
    border-radius: var(--radius-pill);
    font-size: var(--text-xs);
    font-weight: 400;
    color: var(--color-muted);
    white-space: nowrap;
  }

  .paste-panel {
    margin-top: var(--space-sm);
    padding-top: var(--space-xs);
    border-top: var(--rule-hair) solid var(--color-rule);
  }

  .paste-panel summary {
    width: fit-content;
    cursor: pointer;
    font-size: var(--text-xs);
    color: var(--color-ink-2);
    text-decoration: underline;
    text-decoration-color: var(--color-accent);
    text-underline-offset: 0.16em;
  }

  .paste-panel summary:focus-visible {
    outline: 2px solid var(--color-focus);
    outline-offset: 2px;
  }

  .paste-area {
    width: 100%;
    min-height: 5rem;
    margin: var(--space-xs) 0;
    padding: var(--space-xs);
    border: 1px solid var(--color-muted);
    border-radius: var(--radius-pill);
    background: var(--color-sheet);
    color: var(--color-ink);
    font-family: var(--font-outlier);
    font-size: var(--text-xs);
    line-height: 1.45;
    resize: vertical;
    outline: 2px solid transparent;
    outline-offset: -3px;
  }

  .paste-area:focus-visible {
    outline-color: var(--color-focus);
    border-color: var(--color-ink-2);
  }

  .undo-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2xs) var(--space-sm);
    margin-top: var(--space-xs);
    padding: var(--space-xs);
    background: color-mix(in oklab, var(--color-accent) 5%, var(--color-sheet));
    border-top: var(--rule-hair) solid var(--color-rule);
    border-bottom: var(--rule-hair) solid var(--color-rule);
    font-size: var(--text-xs);
    color: var(--color-ink-2);
  }

  .help-dialog {
    width: min(38rem, calc(100vw - 2rem));
    max-height: min(80dvh, 44rem);
    margin: auto;
    padding: var(--space-lg);
    overflow-y: auto;
    overscroll-behavior: contain;
    border: 0;
    border-top: var(--rule-bar) solid var(--color-ink);
    background: var(--color-sheet);
    color: var(--color-ink);
  }

  .help-dialog::backdrop {
    background: color-mix(in oklab, var(--color-ink) 58%, transparent);
  }

  .help-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-sm);
    padding-bottom: var(--space-sm);
    border-bottom: var(--rule-hair) solid var(--color-rule);
  }

  .help-head h2 {
    font-size: var(--text-section);
  }

  .help-list {
    display: grid;
    gap: var(--space-xs);
    margin: var(--space-md) 0 var(--space-lg);
  }

  .help-list dt {
    font-family: var(--font-display);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .help-list dd {
    margin: 0;
    font-size: var(--text-sm);
    line-height: 1.5;
    color: var(--color-ink-2);
  }

  .action-dock {
    flex: 0 0 auto;
    background: var(--color-paper-2);
    border-top: var(--rule-bar) solid var(--color-ink);
  }

  .action-dock-inner {
    display: grid;
    gap: var(--space-xs);
    padding: var(--space-sm) var(--space-lg);
  }

  .action-dock-copy {
    display: grid;
    gap: 2px;
    min-width: 0;
    font-size: 12px;
    color: var(--color-muted);
  }

  .action-dock-copy strong {
    font-family: var(--font-outlier);
    font-weight: 400;
    line-height: 1.4;
    color: var(--color-ink-2);
    overflow-wrap: anywhere;
  }

  .action-dock-copy .dock-alert {
    font-family: var(--font-body);
    color: var(--color-error-ink);
  }

  .action-dock-controls {
    display: grid;
    gap: var(--space-2xs);
  }

  .action-dock-controls .btn {
    width: 100%;
  }

  .action-dock-primary {
    min-height: 44px;
  }

  @media (min-width: 62.01rem) {
    .points-list--1d {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: var(--space-sm);
    }

    .points-list--1d .point-row {
      grid-template-columns: 1.4rem minmax(0, 1fr) 1.75rem;
    }
  }

  @media (max-width: 75rem) {
    .workspace {
      grid-template-columns: 19rem minmax(0, 1fr);
    }
  }

  @media (max-width: 62rem) {
    .app-shell {
      padding-bottom: calc(8rem + env(safe-area-inset-bottom));
    }

    .btn--topbar {
      margin-left: auto;
    }

    .workspace {
      grid-template-columns: minmax(0, 1fr);
    }

    .rail {
      position: static;
      display: block;
      max-height: none;
      overflow: visible;
    }

    .rail-body {
      overflow: visible;
      padding: var(--space-md) var(--space-lg) var(--space-lg);
    }

    .points-list {
      max-height: none;
      overflow-y: visible;
      scrollbar-gutter: auto;
    }

    .action-dock {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: var(--z-sticky);
      background: var(--color-sheet);
    }

    .action-dock-inner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2xs) var(--space-xs);
      width: 100%;
      max-width: var(--container);
      margin-inline: auto;
      padding: var(--space-xs) var(--gutter);
      padding-bottom: calc(var(--space-xs) + env(safe-area-inset-bottom));
    }

    .action-dock-copy {
      display: flex;
      flex: 1 0 100%;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-sm);
    }

    .action-dock-copy strong {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .action-dock-copy .dock-alert {
      overflow: visible;
      text-overflow: clip;
      white-space: normal;
    }

    .action-dock-controls {
      display: flex;
      width: 100%;
    }

    .action-dock-controls .btn {
      width: auto;
      flex: 1 1 auto;
      white-space: normal;
      padding-inline: var(--space-xs);
    }
  }

  @media (max-width: 48rem) {
    .topbar-inner {
      align-items: flex-start;
    }

    .phase-nav {
      order: 3;
      width: 100%;
      overflow-x: auto;
    }

    .phase-nav ol {
      gap: var(--space-sm);
    }

    .panel {
      padding: var(--space-md);
    }

    .vector-columns {
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-lg);
    }
  }

  @media (pointer: coarse) {
    .select,
    .text-input,
    .coord-input,
    .center-input,
    .btn,
    .seg label {
      min-height: 44px;
    }

    .check-control {
      min-height: 44px;
    }

    .check-control input {
      width: 22px;
      height: 22px;
    }
  }

  @media (max-width: 30rem) {
    .points-head,
    .point-row {
      grid-template-columns: 1.8rem repeat(var(--dims), minmax(0, 1fr)) 2rem;
    }

    .coord-input {
      font-size: 12px;
    }
  }
</style>
