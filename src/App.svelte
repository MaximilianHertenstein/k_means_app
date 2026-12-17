<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import {
    MAX_ITERATIONS,
    assignPoints,
    axisLabel,
    cloneCenters,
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
    showValues?: boolean;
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
  let setupErrorTarget = $state<'points' | 'k' | 'paste' | null>(null);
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
  let showValues = $state(true);
  let focusedPoint = $state<number | null>(null);
  let light = $state(document.documentElement.dataset.theme === 'light');

  function setTheme(useLight: boolean) {
    light = useLight;
    const theme = light ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('k-means-werkstatt:theme', theme);
    } catch {
      // The selected theme still works for the current page.
    }
  }

  function adjustK(delta: number) {
    kDraft = String(Math.max(1, Math.min(pointsDraft.length, Number.isInteger(k) ? k + delta : 1)));
    clearSetupError();
  }

  let helpDialog = $state<HTMLDialogElement | null>(null);

  const latest = $derived(history.length > 0 ? history[history.length - 1] : null);
  const iteration = $derived(history.length + 1);
  const assignments = $derived(pending?.assignments ?? latest?.assignment.assignments ?? null);
  const converged = $derived(latest?.update.converged ?? false);
  const limitReached = $derived(!converged && history.length >= MAX_ITERATIONS);
  const currentStep = $derived(stage === 'setup' ? 1 : stage === 'init' ? 2 : stage === 'run' ? 3 : 4);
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
    showValues = data.showValues !== false;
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

  // Restore before the first render so the plot never mixes example rows with saved coordinates.
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) restorePersistedState(stored);
  } catch {
    // localStorage can be unavailable in private modes; the app still works.
  }

  onDestroy(() => {
    if (setupUndoTimer) clearTimeout(setupUndoTimer);
  });

  $effect(() => {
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
      showValues,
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

  function changeDimension(next: number) {
    if (stage !== 'setup' || next === dimension) return;
    if (next < dimension && pointsDraft.some((row) => row.slice(next).some((value) => value.trim() !== ''))) {
      const proceed = window.confirm(
        `Auf ${next}D wechseln? Die zusätzlichen Koordinaten gehen verloren.`,
      );
      if (!proceed) return;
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
    setupErrorTarget = 'paste';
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

{#snippet icon(path: string, size = 20)}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d={path} />
  </svg>
{/snippet}

<div class="app-shell">
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand">
        <a class="brand-link" href="./" aria-label="Zum Start der K-Means-Werkstatt" onclick={goToStart}>
          <svg width="34" height="34" viewBox="3 3 34 34" fill="currentColor" aria-hidden="true">
            <circle cx="10" cy="12" r="3"/><circle cx="20" cy="7" r="3"/><circle cx="30" cy="12" r="3"/>
            <circle cx="10" cy="28" r="3"/><circle cx="20" cy="33" r="3"/><circle cx="30" cy="28" r="3"/>
            <path d="M20 13 27 20 20 27 13 20Z"/>
          </svg>
          <h1>K-Means-Werkstatt</h1>
        </a>
      </div>

      <nav class="phase-nav" aria-label="Fortschritt">
        <ol>
          {#each ['Daten', 'Start', 'Rechnen', 'Ergebnis'] as phase, index}
            <li class:active={currentStep === index + 1} aria-current={currentStep === index + 1 ? 'step' : undefined}>
              <span class="phase-number">
                {#if currentStep > index + 1}
                  {@render icon('m5 12 4 4L19 6', 16)}
                {:else}
                  {index + 1}
                {/if}
              </span>
              {phase}
            </li>
          {/each}
        </ol>
      </nav>

      <div class="utilities">
        <button class="help-trigger" type="button" onclick={openHelp} aria-label="Hilfe" aria-haspopup="dialog">
          {@render icon('M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9.3 9a2.8 2.8 0 1 1 4.3 2.4c-1.3.8-1.6 1.1-1.6 2.1M12 17h.01')}
          <span>Hilfe</span>
        </button>
        <div class="theme-switch" role="group" aria-label="Farbschema">
          <button type="button" aria-label="Dunkler Modus" title="Dunkler Modus" aria-pressed={!light} onclick={() => setTheme(false)}>
            {@render icon('M20.8 14.1A9 9 0 0 1 9.9 3.2a9 9 0 1 0 10.9 10.9Z')}
          </button>
          <button type="button" aria-label="Heller Modus" title="Heller Modus für den Beamer" aria-pressed={light} onclick={() => setTheme(true)}>
            {@render icon('M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5')}
          </button>
        </div>
      </div>
    </div>
  </header>

  <main class="workspace" class:calculating={pending !== null || latest !== null}>
    <aside class="rail" aria-label="Eingaben und nächste Schritte">
      <div class="rail-body">
      {#if stage === 'setup'}
        <section class="rail-section">
          <div class="section-head">
            <h2>Datenpunkte</h2>
            <span class="section-count">{pointsDraft.length}</span>
          </div>

          <div class="dimensions" role="group" aria-label="Dimension">
            {#each DIMENSIONS as value}
              <button type="button" title={dimensionLabel(value)} aria-pressed={dimension === value}
                onclick={() => changeDimension(value)}>{value}D</button>
            {/each}
          </div>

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
                    onfocus={() => focusedPoint = rowIndex}
                    onblur={() => focusedPoint = null}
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
                  {@render icon('M6 6l12 12M6 18 18 6', 17)}
                </button>
              </div>
              {#if setupErrorTarget === 'points' && setupErrorField?.row === rowIndex}
                <p class="field-error setup-row-error" id="setup-error" role="alert">{setupError}</p>
              {/if}
            {/each}
          </div>

          {#if pointsDraft.length === 0 && setupErrorTarget !== 'points'}
            <p class="empty-note">Noch keine Punkte.</p>
          {/if}

          {#if setupErrorTarget === 'points' && !setupErrorField}
            <p class="field-error setup-row-error" id="setup-error" role="alert">{setupError}</p>
          {/if}

          <div class="inline-actions">
            <button class="btn btn--quiet" type="button" onclick={addPoint}>
              {@render icon('M12 5v14M5 12h14', 18)} Punkt hinzufügen
            </button>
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
          <div class="k-row">
            <div>
              <label for="k-value">Clusterzahl k</label>
              {#if pointsDraft.length > 0}
                <span class="k-range">{pointsDraft.length === 1 ? 'nur 1' : `1 bis ${pointsDraft.length}`}</span>
              {/if}
            </div>
            <div class="stepper">
            <button type="button" aria-label="k verringern" disabled={!pointsDraft.length || (validK && k === 1)} onclick={() => adjustK(-1)}>
              {@render icon('M5 12h14', 18)}
            </button>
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
            <button type="button" aria-label="k erhöhen" disabled={!pointsDraft.length || (validK && k === pointsDraft.length)} onclick={() => adjustK(1)}>
              {@render icon('M12 5v14M5 12h14', 18)}
            </button>
            </div>
          </div>
          {#if setupErrorTarget === 'k'}
            <p class="field-error" id="setup-error" role="alert">{setupError}</p>
          {/if}
          <details class="paste-panel">
            <summary>
              {@render icon('M9 5H5v16h14V5h-4M9 3h6v4H9zM9 12h6m-6 4h4', 18)}
              Punkte aus Text einfügen
              {@render icon('m6 9 6 6 6-6', 18)}
            </summary>
            <label class="field-label" for="paste-points">
              Ein Punkt pro Zeile.{#if dimension > 1} Trenne die Koordinaten mit Semikolon, Tab oder Leerzeichen.{/if}
            </label>
            <textarea
              id="paste-points"
              class="paste-area"
              bind:value={pasteText}
              oninput={clearSetupError}
              aria-invalid={setupErrorTarget === 'paste'}
              aria-describedby={setupErrorTarget === 'paste' ? 'setup-error' : undefined}
              rows="3"
              placeholder={exampleDrafts(dimension).slice(0, 3).map((row) => row.join('; ')).join('\n')}
            ></textarea>
            {#if setupErrorTarget === 'paste'}
              <p class="field-error" id="setup-error" role="alert">{setupError}</p>
            {/if}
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
            <button class="btn btn--text" type="button" onclick={requestRestartInitialization}>
              Startwerte zurücksetzen
            </button>
          </div>
        {:else if stage === 'run' || stage === 'done'}
          <section class="rail-section run-controls">
            <div class="iteration-status" role="status">
              {#if stage === 'done'}
                <h2>{converged ? 'Konvergenz erreicht' : 'Iterationsgrenze erreicht'}</h2>
                <p>Nach {history.length} {history.length === 1 ? 'Iteration' : 'Iterationen'}</p>
              {:else}
                <h2>Iteration {iteration}</h2>
                <span class="visually-hidden">{pending ? 'Zuordnung berechnet' : 'Punkte zuordnen'}</span>
              {/if}
            </div>

            {#if stage === 'run'}
              <ol class="step-track">
                <li class:done={pending !== null} class:active={pending === null}>
                  <span class="step-marker">
                    {#if pending}{@render icon('m5 12 4 4L19 6', 17)}{:else}1{/if}
                  </span> Punkte zuordnen
                </li>
                <li class:active={pending !== null}>
                  <span class="step-marker">2</span> Mittelpunkte berechnen
                </li>
              </ol>
            {/if}
            <button class="btn btn--text" type="button" onclick={requestEditData}>
              {@render icon('M4 20l4-1L20 7l-3-3L5 16Zm10-13 3 3', 18)} Daten bearbeiten
            </button>
          </section>
        {/if}
      {/if}
      </div>

      <div class="action-dock" role="region" aria-label="Nächster Schritt">
        <div class="action-dock-inner">
          <div class="action-dock-controls">
            {#if canGoBack}
              <button class="btn btn--quiet action-dock-back" type="button" onclick={backAction}>
                {@render icon('M20 12H4m7-7-7 7 7 7', 18)}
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
              {@render icon('M4 12h16m-7-7 7 7-7 7')}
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
          <div class="plot-options">
            {#if dimension === 1 && points.length > 0 && points.length <= 18}
              <label class="check-control">
                <input type="checkbox" role="switch" bind:checked={showValues} />
                Werte anzeigen
              </label>
            {/if}
            {#if dimension <= 2 && plotCenters.length > 0}
                <label class="check-control">
                  <input type="checkbox" role="switch" bind:checked={showRegions} />
                  Cluster-Regionen
                </label>
            {/if}
          </div>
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
              {showValues}
              focusedPoint={stage === 'setup' ? focusedPoint : null}
              condensed={pending !== null || latest !== null}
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

      {#if stage === 'run' || stage === 'done'}
        <Protocol
          {stage}
          {points}
          init={{ method: initMethod, indices: initIndices, centers: startCenters }}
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
      <button class="icon-btn" type="button" aria-label="Hilfe schließen" onclick={closeHelp}>
        {@render icon('M6 6l12 12M6 18 18 6')}
      </button>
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
    --bar-height: 4.5rem;
    --rail-width: clamp(22rem, 28vw, 27rem);
    --rail-inset: clamp(1.25rem, 2vw, 2rem);
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
  }

  .topbar {
    border-bottom: 1px solid var(--color-rule);
    background: var(--color-paper);
  }

  .topbar-inner {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: var(--space-md);
    min-height: var(--bar-height);
    padding: var(--space-xs) var(--rail-inset);
  }

  .brand {
    min-width: 0;
  }

  .brand-link {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    width: fit-content;
    color: inherit;
    text-decoration: none;
  }

  .brand-link:hover {
    opacity: 0.8;
  }

  .phase-nav ol {
    display: flex;
    align-items: center;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--text-xs);
    color: var(--color-muted);
    font-weight: 500;
    white-space: nowrap;
  }

  .phase-nav li {
    display: inline-flex;
    align-items: center;
    gap: var(--space-xs);
  }

  .phase-nav li + li::before {
    content: "";
    height: 1px;
    width: clamp(1rem, 3vw, 4rem);
    background: var(--color-rule-2);
    margin: 0 0.4rem 0 0.9rem;
  }

  .phase-nav li.active {
    color: var(--color-ink);
    font-weight: 700;
  }

  .phase-number {
    display: grid;
    place-items: center;
    width: 1.6rem;
    height: 1.6rem;
    font-size: 0.875rem;
    border-radius: 50%;
    border: 1px solid var(--color-rule-2);
  }

  .phase-nav li.active .phase-number {
    border-color: var(--color-ink);
    background: var(--color-ink);
    color: var(--color-sheet);
  }

  .utilities, .help-trigger, .theme-switch, .dimensions, .stepper {
    display: flex;
    align-items: center;
  }

  .utilities {
    justify-self: end;
    gap: var(--space-md);
  }

  .theme-switch, .dimensions, .stepper {
    border: 1px solid var(--color-rule);
    border-radius: 10px;
    background: var(--color-paper-2);
    padding: 3px;
    gap: 2px;
  }

  .dimensions {
    margin-bottom: var(--space-md);
  }

  .utilities button, .dimensions button, .stepper button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.45rem;
    min-height: 2.125rem;
    min-width: 2.4rem;
    border: 0;
    border-radius: 6px;
    color: var(--color-muted);
    background: transparent;
    font-size: var(--text-xs);
    font-weight: 600;
    cursor: pointer;
  }

  .dimensions button {
    flex: 1;
  }

  .utilities button:hover, .dimensions button:hover, .stepper button:enabled:hover {
    color: var(--color-ink);
    background: var(--color-paper-3);
  }

  .theme-switch button[aria-pressed="true"], .dimensions button[aria-pressed="true"] {
    color: var(--color-paper);
    background: var(--color-ink);
  }

  .workspace {
    width: 100%;
    flex: 1;
    display: grid;
    grid-template-columns: var(--rail-width) minmax(0, 1fr);
    align-items: start;
    position: relative;
  }

  .workspace::before {
    content: "";
    position: absolute;
    inset: 0 auto 0 calc(var(--rail-width) - 1px);
    border-left: 1px solid var(--color-rule);
  }

  .rail {
    position: sticky;
    top: 0;
    display: flex;
    flex-direction: column;
    max-height: calc(100dvh - var(--bar-height) - 1px);
    margin-right: 1px;
  }

  .rail-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: var(--rail-inset) var(--rail-inset) var(--space-2xs);
    scrollbar-width: thin;
  }

  .rail-section {
    padding-bottom: var(--space-sm);
  }

  .rail-section + .rail-section {
    padding-top: var(--space-lg);
    border-top: 1px solid var(--color-rule);
  }

  .section-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-xs);
    margin-bottom: var(--space-lg);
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
    margin-right: auto;
    font-size: var(--text-md);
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

  .text-input,
  .coord-input,
  .center-input {
    min-width: 0;
    height: 2.625rem;
    border: 1px solid var(--color-rule-2);
    border-radius: var(--radius-pill);
    background: var(--color-paper-2);
    color: var(--color-ink);
    font-family: var(--font-outlier);
    font-size: var(--text-md);
    font-variant-numeric: tabular-nums;
    outline: 2px solid transparent;
    outline-offset: -3px;
    transition:
      background-color var(--dur-micro) var(--ease-out),
      border-color var(--dur-micro) var(--ease-out);
  }

  .text-input {
    padding: 0 var(--space-xs);
  }

  .text-input:hover,
  .coord-input:hover,
  .center-input:hover {
    border-color: var(--color-ink-2);
  }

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
    font-size: var(--text-xs);
    color: var(--color-muted);
    font-family: var(--font-outlier);
  }

  .coord-head {
    text-align: center;
  }

  .points-list {
    max-height: max(16rem, 42dvh);
    overflow-y: auto;
    overflow-x: hidden;
    scrollbar-width: thin;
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
  }

  .point-id {
    font-weight: 550;
    font-size: var(--text-xs);
    color: var(--color-muted);
    font-variant-numeric: tabular-nums;
  }

  .coord-input {
    width: 100%;
    padding: 0 0.2rem;
    text-align: center;
    font-size: var(--text-sm);
    font-weight: 550;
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

  .icon-btn:hover {
    background: var(--color-paper-3);
    color: var(--color-error);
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
    justify-content: space-between;
    gap: var(--space-xs);
    margin: var(--space-sm) 0;
  }

  .inline-actions .btn {
    font-size: var(--text-xs);
    padding-inline: var(--space-xs);
  }

  .k-row {
    display: flex;
    align-items: center;
    gap: var(--space-xs);
    justify-content: space-between;
    line-height: 1.25;
  }

  .k-row label {
    font-size: var(--text-title);
    font-weight: 650;
    letter-spacing: var(--tracking-display);
  }

  .k-input {
    height: 2.25rem;
    width: 3.25rem;
    text-align: center;
    font-weight: 600;
    background: var(--color-paper);
  }

  .k-range {
    display: block;
    font-size: var(--text-xs);
    color: var(--color-muted);
    margin-top: var(--space-2xs);
  }

  .stepper button {
    color: var(--color-ink);
  }

  .stepper button:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-xs);
    min-height: 2.6rem;
    padding: 0 var(--space-md);
    border: 1px solid var(--color-ink);
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-ink);
    font-family: var(--font-display);
    font-size: var(--text-sm);
    font-weight: 600;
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
    background: var(--color-paper-3);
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
    border-color: var(--color-rule);
    color: var(--color-ink-2);
  }

  .btn--text {
    position: relative;
    min-height: 36px;
    padding: 0;
    border-color: transparent;
    color: var(--color-muted);
    font-size: var(--text-sm);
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
    text-decoration: underline;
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
    gap: var(--space-xs);
    min-width: 0;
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
    min-height: 2.8rem;
    padding: var(--space-3xs) var(--space-xs);
    border: 1px solid var(--color-rule);
    border-radius: var(--radius-pill);
    background: var(--color-paper-2);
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
    margin-top: var(--space-lg);
  }

  .center-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2xs);
    padding: var(--space-2xs) 0;
    border-top: var(--rule-hair) solid var(--color-rule);
  }

  .cluster-swatch {
    width: 9px;
    height: 9px;
    flex: 0 0 auto;
    background: var(--cluster);
    border-radius: 1px;
  }

  .center-id {
    width: 1.7rem;
    font-family: var(--font-outlier);
    font-size: var(--text-sm);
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
    width: 4.25rem;
    flex-grow: 1;
    padding: 0 var(--space-2xs);
  }

  .center-origin {
    font-family: var(--font-outlier);
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

  .iteration-status {
    padding-bottom: var(--space-sm);
    border-bottom: var(--rule-hair) solid var(--color-rule);
  }

  .iteration-status p {
    margin-top: var(--space-xs);
    font-size: var(--text-sm);
    color: var(--color-muted);
  }

  .step-track {
    list-style: none;
    margin: var(--space-lg) 0;
    padding: 0;
    display: grid;
    gap: var(--space-xs);
  }

  .step-track li {
    display: flex;
    align-items: center;
    gap: var(--space-xs);
    font-size: var(--text-sm);
    color: var(--color-muted);
  }

  .step-marker {
    display: inline-grid;
    place-items: center;
    width: 1.8rem;
    height: 1.8rem;
    border: 1px solid var(--color-rule);
    border-radius: 50%;
    font-family: var(--font-outlier);
    font-size: var(--text-xs);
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
    padding: var(--rail-inset) var(--gutter) var(--space-xl);
    min-width: 0;
  }

  .panel {
    min-width: 0;
  }

  .panel-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
    margin-bottom: var(--space-lg);
  }

  .plot-options {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-sm) var(--space-lg);
  }

  .calculating .panel-head {
    margin-bottom: var(--space-sm);
  }

  .panel-sub {
    margin-top: var(--space-3xs);
    font-size: var(--text-sm);
    color: var(--color-muted);
  }

  .plot-body {
    position: relative;
    border: 1px solid var(--color-rule);
    border-radius: 12px;
    overflow: hidden;
  }

  .plot-empty {
    margin-top: var(--space-sm);
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

  .check-control {
    display: inline-flex;
    align-items: center;
    gap: var(--space-xs);
    font-size: var(--text-xs);
    color: var(--color-ink-2);
    cursor: pointer;
  }

  .check-control input {
    appearance: none;
    width: 2.25rem;
    height: 1.25rem;
    margin: 0;
    padding: 2px;
    border: 1px solid var(--color-rule-2);
    background: var(--color-paper-3);
    border-radius: 1rem;
    cursor: pointer;
  }

  .check-control input::before {
    display: block;
    content: "";
    height: 100%;
    aspect-ratio: 1;
    border-radius: 50%;
    background: var(--color-ink);
    transition: transform var(--dur-short) var(--ease-out);
  }

  .check-control input:checked {
    background: var(--color-ink);
    border-color: var(--color-ink);
  }

  .check-control input:checked::before {
    transform: translateX(1rem);
    background: var(--color-paper);
  }

  @media (forced-colors: active) {
    .check-control input { appearance: auto; }
    .check-control input::before { display: none; }
  }

  .plot-state {
    margin-bottom: var(--space-sm);
    font-size: var(--text-xs);
    line-height: 1.45;
    color: var(--color-ink-2);
  }

  .plot-state strong {
    color: var(--color-ink);
    margin-right: var(--space-2xs);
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
    font-size: var(--text-xs);
    font-weight: 650;
    color: var(--cluster, var(--color-ink-2));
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
    margin-top: var(--space-lg);
    padding-top: var(--space-sm);
    border-top: var(--rule-hair) solid var(--color-rule);
  }

  .paste-panel summary {
    display: flex;
    align-items: center;
    gap: var(--space-xs);
    min-height: 2.5rem;
    cursor: pointer;
    font-size: var(--text-xs);
    color: var(--color-ink-2);
    font-weight: 550;
  }

  .paste-panel summary::-webkit-details-marker { display: none; }
  .paste-panel summary svg:last-child { margin-left: auto; }
  .paste-panel[open] summary svg:last-child { transform: rotate(180deg); }
  .paste-panel[open] summary {
    margin-bottom: var(--space-sm);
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
    border: 1px solid var(--color-rule-2);
    border-radius: 12px;
    background: var(--color-sheet);
    color: var(--color-ink);
  }

  .help-dialog::backdrop {
    background: rgb(0 0 0 / 65%);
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
    background: var(--color-paper);
  }

  .action-dock-inner {
    display: grid;
    gap: var(--space-xs);
    padding: var(--space-md) var(--rail-inset) var(--rail-inset);
  }

  .action-dock-controls {
    display: grid;
    gap: var(--space-xs);
  }

  .action-dock-controls .btn {
    width: 100%;
  }

  .action-dock-primary {
    min-height: 3rem;
    font-size: var(--text-md);
    font-weight: 700;
  }

  .action-dock-primary svg {
    transition: transform var(--dur-short) var(--ease-out);
  }

  .action-dock-primary:hover svg { transform: translateX(3px); }

  @media (min-width: 22rem) {
    .points-list--1d {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: var(--space-lg);
    }

    .points-list--1d .point-row {
      grid-template-columns: 1.8rem minmax(0, 1fr) 2rem;
    }
  }

  @media (max-width: 70rem) {
    .topbar-inner { grid-template-columns: 1fr auto auto; }
    .phase-nav li + li::before { width: 1rem; margin-inline: 0.25rem 0; }
    .app-shell { --rail-width: 21rem; }
  }

  @media (min-width: 59.01rem) and (max-height: 50rem) {
    .rail-body, .stage-column { padding-top: var(--space-md); }
    .section-head, .dimensions { margin-bottom: var(--space-sm); }
    .rail-section { padding-bottom: var(--space-xs); }
    .rail-section + .rail-section { padding-top: var(--space-sm); }
    .point-row { padding-block: 2px; }
    .paste-panel { margin-top: var(--space-sm); padding-top: var(--space-2xs); }
    .action-dock-inner { padding-block: var(--space-sm); }
  }

  @media (max-width: 59rem) {
    .app-shell {
      padding-bottom: calc(5rem + env(safe-area-inset-bottom));
      --rail-inset: var(--gutter);
    }

    .workspace::before { display: none; }

    .workspace {
      grid-template-columns: minmax(0, 1fr);
      align-content: start;
    }

    .rail {
      position: static;
      display: block;
      max-height: none;
      overflow: visible;
      border-bottom: 1px solid var(--color-rule);
      margin: 0;
    }

    .rail-body {
      overflow: visible;
      padding: var(--space-md) var(--gutter) var(--space-xs);
    }

    .run-controls {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: var(--space-xs);
      padding-bottom: 0;
    }

    .iteration-status { padding: 0; border: 0; }
    .step-track { display: none; }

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
      border-top: 1px solid var(--color-rule);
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

    .action-dock-controls {
      display: flex;
      width: 100%;
    }

    .action-dock-controls .btn {
      width: auto;
      flex: 1 1 auto;
      white-space: normal;
      padding-inline: var(--space-xs);
      font-size: var(--text-sm);
    }
  }

  @media (max-width: 54rem) {
    .topbar-inner {
      grid-template-columns: 1fr auto;
      gap: var(--space-sm) var(--space-xs);
      padding-block: var(--space-sm);
    }

    .phase-nav {
      grid-column: 1 / -1;
      grid-row: 2;
    }

    .phase-nav ol {
      justify-content: space-between;
    }

    .phase-nav li + li::before { display: none; }

    .vector-columns {
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-lg);
    }
  }

  @media (pointer: coarse) {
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

    .dimensions button, .utilities button { min-height: 2.5rem; }
  }

  @media (max-width: 30rem) {
    .help-trigger span, .action-dock-controls svg { display: none; }
    .utilities { gap: 2px; }
    .utilities button { min-width: 2rem; padding: 4px; }
    .brand-link { gap: 5px; }
    .brand-link svg { width: 25px; }
    .brand-link h1 { font-size: clamp(0.94rem, 4.8vw, 1.25rem); }
    .phase-nav li { gap: 4px; font-size: 0.8125rem; }
    .phase-number { width: 1.25rem; height: 1.25rem; font-size: 0.75rem; }
    .points-list--1d { column-gap: var(--space-xs); }
    .points-head,
    .point-row {
      grid-template-columns: 1.8rem repeat(var(--dims), minmax(0, 1fr)) 2rem;
    }
  }
</style>
