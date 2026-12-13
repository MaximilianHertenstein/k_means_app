<script lang="ts">
  import type { AssignmentResult, InitInfo, IterationRecord, Point, UpdateResult } from './kmeans';
  import { formatCoord } from './kmeans';
  import { clusterColor } from './palette';
  import AssignmentTable from './AssignmentTable.svelte';
  import ClusterMembership from './ClusterMembership.svelte';
  import UpdateDetails from './UpdateDetails.svelte';

  interface Props {
    stage: 'setup' | 'init' | 'run' | 'done';
    points: Point[];
    centers: Point[];
    init: InitInfo | null;
    pending: AssignmentResult | null;
    history: IterationRecord[];
    converged: boolean;
    limitReached: boolean;
  }

  let { stage, points, centers, init, pending, history, converged, limitReached }: Props = $props();

  const latest = $derived(history.length > 0 ? history[history.length - 1] : null);
  const older = $derived(pending ? history : history.slice(0, -1));

  function methodText(info: InitInfo | null): string {
    if (!info) return '';
    if (info.method === 'manual') return 'Manuell gesetzt.';
    if (info.method === 'between') return 'Zufällig im Bereich der Datenpunkte.';
    if (info.method === 'random') {
      return `Zufällig aus den Datenpunkten gewählt: ${info.indices?.map((index) => `P${index + 1}`).join(', ') ?? ''}.`;
    }
    return `Erste k Punkte: ${info.indices?.map((index) => `P${index + 1}`).join(', ') ?? ''}.`;
  }

  function movedText(record: IterationRecord): string {
    if (record.movedCount === null) return 'erste Zuordnung';
    if (record.movedCount === 0) return 'keine Wechsel';
    if (record.movedCount === 1) return '1 Punkt wechselte';
    return `${record.movedCount} Punkte wechselten`;
  }

  function iterationHeading(record: IterationRecord): string {
    return `Iteration ${record.number}`;
  }

  function centerSummary(update: UpdateResult): string {
    return update.calculations
      .map(
        (calculation) =>
          `C${calculation.clusterIndex + 1}: ${formatCoord(update.centersBefore[calculation.clusterIndex])} → ${formatCoord(calculation.means)}`,
      )
      .join(' · ');
  }
</script>

<section class="panel protocol" aria-labelledby="protocol-title">
  <h2 class="visually-hidden" id="protocol-title" tabindex="-1">Rechenweg</h2>

  {#if init}
    <div class="init-record">
      <div class="init-head">
        <h3>Startwerte</h3>
        <span class="method">{methodText(init)}</span>
      </div>
      <div class="init-centers">
        {#each centers as center, index}
          <span class="init-center" style={`--cluster: ${clusterColor(index)}`}>
            <span class="swatch" aria-hidden="true"></span>
            C{index + 1}
            <span class="mono">{formatCoord(center)}</span>
          </span>
        {/each}
      </div>
    </div>

    {#if stage !== 'init'}
      {#if pending}
        <div class="step-block current">
          <div class="step-head">
            <h3>Iteration {pending.iteration}: Zuordnung</h3>
            <span class="step-tag">aktueller Schritt</span>
          </div>
          <h4 class="calculation-heading">Abstandsrechnung je Punkt</h4>
          <AssignmentTable result={pending} label={`Abstandstabelle Iteration ${pending.iteration}`} />
          <ClusterMembership points={points} centers={pending.centers} assignments={pending.assignments} />
        </div>
      {/if}

      {#if latest && !pending}
        <details class="iteration" open>
          <summary>
            <span class="iteration-title">{iterationHeading(latest)}</span>
            <span class="iteration-meta">
              <span>{movedText(latest)}</span>
              {#if latest.update.converged}<span class="done-tag">konvergiert</span>{/if}
            </span>
          </summary>
          <div class="iteration-body">
            <div class="step-block">
              <h3>1. Zuordnung</h3>
              <h4 class="calculation-heading">Abstandsrechnung je Punkt</h4>
              <AssignmentTable
                result={latest.assignment}
                label={`Abstandstabelle Iteration ${latest.number}`}
              />
              <ClusterMembership
                points={points}
                centers={latest.assignment.centers}
                assignments={latest.assignment.assignments}
              />
            </div>
            <div class="step-block">
              <h3>2. Mittelpunkte</h3>
              <UpdateDetails update={latest.update} points={points} />
              <p class="center-summary">{centerSummary(latest.update)}</p>
            </div>
          </div>
        </details>
      {/if}

      {#if older.length > 0}
        <div class="history">
          <h3 class="history-title">Frühere Iterationen</h3>
          {#each older as record (record.number)}
            <details class="iteration iteration--old">
              <summary>
                <span class="iteration-title">{iterationHeading(record)}</span>
                <span class="iteration-meta">
                  <span>{movedText(record)}</span>
                  {#if record.update.converged}<span class="done-tag">konvergiert</span>{/if}
                </span>
              </summary>
              <div class="iteration-body">
                <div class="step-block">
                  <h3>1. Zuordnung</h3>
                  <h4 class="calculation-heading">Abstandsrechnung je Punkt</h4>
                  <AssignmentTable
                    result={record.assignment}
                    label={`Abstandstabelle Iteration ${record.number}`}
                  />
                  <ClusterMembership
                    points={points}
                    centers={record.assignment.centers}
                    assignments={record.assignment.assignments}
                  />
                </div>
                <div class="step-block">
                  <h3>2. Mittelpunkte</h3>
                  <UpdateDetails update={record.update} points={points} />
                  <p class="center-summary">{centerSummary(record.update)}</p>
                </div>
              </div>
            </details>
          {/each}
        </div>
      {/if}

      {#if stage === 'done'}
        {#if converged}
          <div class="notice notice--done" role="status">
            <h3>Konvergenz erreicht</h3>
            <p>
              Nach {history.length} {history.length === 1 ? 'Iteration' : 'Iterationen'} stimmen die neu
              berechneten Mittelpunkte mit den vorherigen überein. Damit bleibt auch die Zuordnung stabil, und
              der Algorithmus stoppt.
            </p>
            {#if history.length > 0}
              <div class="final-centers">
                <p class="final-centers-title">Startwerte → Endwerte</p>
                <ul>
                  {#each history[0].centersBefore as startCenter, centerIndex}
                    <li>
                      <span class="mono">C{centerIndex + 1}</span>
                      <span class="mono">{formatCoord(startCenter)}</span>
                      <span aria-hidden="true">→</span>
                      <span class="mono">{formatCoord(latest?.update.newCenters[centerIndex] ?? startCenter)}</span>
                    </li>
                  {/each}
                </ul>
              </div>
            {/if}
          </div>
        {:else if limitReached}
          <div class="notice" role="status">
            <h3>Iterationsgrenze erreicht</h3>
            <p>
              Nach {history.length} Iterationen hat sich noch keine vollständige Konvergenz eingestellt. Der
              Lauf stoppt an der Obergrenze von 100 Iterationen.
            </p>
          </div>
        {/if}
      {/if}
    {/if}
  {/if}
</section>

<style>
  .panel {
    min-width: 0;
    background: var(--color-sheet);
    border-top: var(--rule-bar) solid var(--color-ink);
    padding: var(--space-lg);
  }

  .init-record {
    padding: var(--space-md) 0;
    border-bottom: var(--rule-hair) solid var(--color-rule);
  }

  .init-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-2xs) var(--space-md);
  }

  h3 {
    font-size: var(--text-title);
    line-height: 1.25;
  }

  .method {
    color: var(--color-muted);
    font-size: var(--text-xs);
  }

  .init-centers {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-xs) var(--space-lg);
    margin-top: var(--space-xs);
  }

  .init-center {
    display: inline-flex;
    align-items: baseline;
    gap: var(--space-2xs);
    font-size: var(--text-xs);
    color: var(--color-ink-2);
  }

  .swatch {
    width: 7px;
    height: 7px;
    flex: 0 0 auto;
    align-self: center;
    background: var(--cluster);
    border-radius: 1px;
  }

  .mono {
    font-family: var(--font-outlier);
    font-variant-numeric: tabular-nums;
    color: var(--color-ink);
  }

  .step-block {
    padding-top: var(--space-md);
  }

  .step-block.current {
    padding-bottom: var(--space-md);
    border-bottom: var(--rule-hair) solid var(--color-rule);
  }

  .step-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-xs);
    margin-bottom: var(--space-sm);
  }

  .step-tag {
    padding: var(--space-3xs) var(--space-2xs);
    border: 1px solid var(--color-accent-2);
    border-radius: 2px;
    color: var(--color-accent-2);
    font-size: 12px;
  }

  .iteration {
    border-top: var(--rule-bar) solid var(--color-rule-2);
    content-visibility: auto;
    contain-intrinsic-size: auto 20rem;
  }

  .iteration summary {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-xs) var(--space-md);
    padding: var(--space-sm) 0;
    cursor: pointer;
    list-style: none;
    transition: background-color var(--dur-micro) var(--ease-out);
  }

  .iteration summary::-webkit-details-marker {
    display: none;
  }

  .iteration summary::before {
    content: "+";
    width: 1rem;
    font-family: var(--font-outlier);
    font-size: var(--text-sm);
    color: var(--color-accent);
  }

  .iteration[open] summary::before {
    content: "−";
  }

  .iteration summary:hover {
    background: color-mix(in oklab, var(--color-accent) 4%, transparent);
  }

  .iteration summary:focus-visible {
    outline: 2px solid var(--color-focus);
    outline-offset: 2px;
  }

  .iteration-title {
    flex: 1;
    font-family: var(--font-display);
    font-size: var(--text-md);
    font-weight: 600;
    color: var(--color-ink);
  }

  .iteration-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-xs);
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

  .done-tag {
    padding: var(--space-3xs) var(--space-2xs);
    border: 1px solid var(--color-accent-2);
    border-radius: 2px;
    color: var(--color-accent-2);
    font-family: var(--font-body);
    font-size: 12px;
  }

  .iteration-body {
    padding-bottom: var(--space-md);
  }

  .iteration-body h3 {
    margin-bottom: var(--space-xs);
    color: var(--color-ink-2);
  }

  .calculation-heading {
    margin: var(--space-md) 0 var(--space-xs);
    font-family: var(--font-display);
    font-size: var(--text-sm);
    font-weight: 600;
    line-height: 1.25;
    color: var(--color-ink-2);
  }

  .center-summary {
    margin-top: var(--space-sm);
    padding-top: var(--space-xs);
    border-top: var(--rule-hair) solid var(--color-rule);
    font-family: var(--font-outlier);
    font-size: var(--text-xs);
    line-height: 1.5;
    color: var(--color-ink-2);
    overflow-wrap: anywhere;
  }

  .history {
    margin-top: var(--space-xl);
  }

  .history-title {
    padding-bottom: var(--space-xs);
    border-bottom: var(--rule-hair) solid var(--color-rule);
    font-size: var(--text-sm);
    color: var(--color-muted);
    font-family: var(--font-body);
    font-weight: 500;
  }

  .iteration--old {
    border-top: var(--rule-hair) solid var(--color-rule);
  }

  .notice {
    margin-top: var(--space-xl);
    padding: var(--space-md) 0 var(--space-md) var(--space-md);
    border-left: var(--rule-bar) solid var(--color-rule-2);
    background: color-mix(in oklab, var(--color-paper-3) 22%, transparent);
  }

  .notice--done {
    border-left-color: var(--color-accent);
    background: color-mix(in oklab, var(--color-accent) 6%, transparent);
  }

  .notice h3 {
    font-size: var(--text-md);
  }

  .notice p {
    margin-top: var(--space-2xs);
    max-width: 68ch;
    font-size: var(--text-sm);
    color: var(--color-ink-2);
  }

  .final-centers {
    margin-top: var(--space-md);
    padding-top: var(--space-sm);
    border-top: var(--rule-hair) solid var(--color-rule);
  }

  .final-centers-title {
    margin: 0;
    font-family: var(--font-body);
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

  .final-centers ul {
    display: grid;
    gap: var(--space-2xs);
    margin: var(--space-xs) 0 0;
    padding: 0;
    list-style: none;
    font-size: var(--text-xs);
  }

  .final-centers li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-xs);
  }

  @media (max-width: 60rem) {
    .panel {
      padding: var(--space-md);
    }
  }
</style>
