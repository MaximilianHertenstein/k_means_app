<script lang="ts">
  import type { AssignmentResult, InitInfo, IterationRecord, Point, UpdateResult } from './kmeans';
  import { formatCoord } from './kmeans';
  import { clusterColor } from './palette';
  import AssignmentTable from './AssignmentTable.svelte';
  import ClusterMembership from './ClusterMembership.svelte';
  import UpdateDetails from './UpdateDetails.svelte';

  interface Props {
    stage: 'run' | 'done';
    points: Point[];
    init: InitInfo;
    pending: AssignmentResult | null;
    history: IterationRecord[];
    converged: boolean;
    limitReached: boolean;
  }

  let { stage, points, init, pending, history, converged, limitReached }: Props = $props();

  const latest = $derived(history.length > 0 ? history[history.length - 1] : null);
  const older = $derived(pending ? history : history.slice(0, -1));

  function methodText(info: InitInfo): string {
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

  function centerSummary(update: UpdateResult): string {
    return update.calculations
      .map(
        (calculation) =>
          `C${calculation.clusterIndex + 1}: ${formatCoord(update.centersBefore[calculation.clusterIndex])} → ${formatCoord(calculation.means)}`,
      )
      .join(' · ');
  }
</script>

{#snippet assignment(result: AssignmentResult)}
  <AssignmentTable {result} label={`Abstandstabelle Iteration ${result.iteration}`} />
  <ClusterMembership {points} centers={result.centers} assignments={result.assignments} />
{/snippet}

{#snippet iteration(record: IterationRecord, current: boolean)}
  <details class="iteration" class:iteration--old={!current} open={current}>
    <summary>
      <span class="iteration-title">Iteration {record.number}{current ? ': Mittelpunkte' : ''}</span>
      <span class="iteration-meta">
        <span>{movedText(record)}</span>
        {#if record.update.converged}<span class="done-tag">konvergiert</span>{/if}
      </span>
    </summary>
    <div class="iteration-body">
      {#if !current}
        <h3>1. Zuordnung</h3>
        {@render assignment(record.assignment)}
        <h3>2. Mittelpunkte</h3>
      {/if}
      <UpdateDetails update={record.update} {points} />
      <p class="center-summary">{centerSummary(record.update)}</p>
      {#if current}
        <details class="assignment-record">
          <summary>Zuordnung aus Iteration {record.number}</summary>
          {@render assignment(record.assignment)}
        </details>
      {/if}
    </div>
  </details>
{/snippet}

<section class="panel protocol" aria-labelledby="protocol-title">
  <h2 class="visually-hidden" id="protocol-title" tabindex="-1">Rechenweg</h2>

  {#if stage === 'done' && latest && converged}
    <ClusterMembership {points} centers={latest.update.newCenters} assignments={latest.assignment.assignments} />
  {/if}
  {#if pending}
    <div class="step-block current">
      <div class="step-head">
        <h3>Iteration {pending.iteration}: Zuordnung</h3>
      </div>
      {@render assignment(pending)}
    </div>
  {:else if latest}
    {@render iteration(latest, true)}
  {/if}

  {#if older.length > 0}
    <div class="history">
      <h3 class="history-title">Frühere Iterationen</h3>
      {#each older as record (record.number)}
        {@render iteration(record, false)}
      {/each}
    </div>
  {/if}

  {#if stage === 'done' && latest}
    <div class="notice" role="status">
      {#if converged}
        <p>Die Mittelpunkte ändern sich nicht mehr. Die Zuordnung bleibt damit gleich.</p>
        {#if history.length > 1}
          <div class="final-centers">
            <p class="final-centers-title">Startwerte → Endwerte</p>
            <ul>
              {#each init.centers as startCenter, centerIndex}
                <li>
                  <span class="mono">C{centerIndex + 1}</span>
                  <span class="mono">{formatCoord(startCenter)}</span>
                  <span aria-hidden="true">→</span>
                  <span class="mono">{formatCoord(latest.update.newCenters[centerIndex])}</span>
                </li>
              {/each}
            </ul>
          </div>
        {/if}
      {:else if limitReached}
        <p>Nach {history.length} Iterationen ändern sich die Mittelpunkte noch. Der Lauf endet hier.</p>
      {/if}
    </div>
  {/if}
  <details class="init-record" open={!pending && !latest}>
    <summary>Startwerte</summary>
    <p class="method">{methodText(init)}</p>
    <div class="init-centers">
      {#each init.centers as center, index}
        <span class="init-center" style={`--cluster: ${clusterColor(index)}`}>
          <span class="swatch" aria-hidden="true"></span>
          C{index + 1}
          <span class="mono">{formatCoord(center)}</span>
        </span>
      {/each}
    </div>
  </details>
</section>

<style>
  .panel {
    min-width: 0;
    background: var(--color-sheet);
    margin-top: var(--space-xs);
  }

  .init-record {
    padding: var(--space-md) 0;
    margin-top: var(--space-sm);
  }

  .init-record summary, .assignment-record summary {
    font-weight: 600;
    color: var(--color-ink-2);
    cursor: pointer;
    padding-block: 0.4rem;
  }

  .assignment-record {
    margin-top: var(--space-sm);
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

  .step-block.current {
    padding-top: var(--space-sm);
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

  .step-head h3, .iteration:not(.iteration--old) .iteration-title {
    font-size: var(--text-section);
    font-weight: var(--display-weight);
    letter-spacing: var(--tracking-display);
  }

  .iteration {
    content-visibility: auto;
    contain-intrinsic-size: auto 20rem;
  }

  .iteration > summary {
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

  .iteration > summary::-webkit-details-marker {
    display: none;
  }

  .iteration > summary::before {
    content: "";
    width: 0.48rem;
    height: 0.48rem;
    border: solid var(--color-muted);
    border-width: 0 2px 2px 0;
    transform: translateY(-0.2rem) rotate(-45deg);
  }

  .iteration[open] > summary::before {
    transform: translate(0.2rem, -0.25rem) rotate(45deg);
  }

  .iteration summary:hover {
    background: color-mix(in oklab, var(--color-accent) 4%, transparent);
  }

  .iteration summary:focus-visible {
    outline: 2px solid var(--color-focus);
    outline-offset: 2px;
  }

  .iteration-title {
    flex: 1 0 auto;
    max-width: 100%;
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
    border-radius: 5px;
    color: var(--color-accent-2);
    font-family: var(--font-body);
    font-size: var(--text-xs);
  }

  .iteration-body {
    padding-bottom: var(--space-md);
  }

  .iteration-body h3 {
    margin-bottom: var(--space-xs);
    color: var(--color-ink-2);
  }

  .center-summary {
    margin-top: var(--space-sm);
    padding-top: var(--space-xs);
    border-top: var(--rule-hair) solid var(--color-rule);
    font-family: var(--font-outlier);
    font-size: var(--text-sm);
    font-weight: 600;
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
    padding: var(--space-md);
    background: var(--color-paper-2);
    border-radius: var(--radius-pill);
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
    font-size: var(--text-sm);
    color: var(--color-muted);
  }

  .final-centers ul {
    display: grid;
    gap: var(--space-2xs);
    margin: var(--space-xs) 0 0;
    padding: 0;
    list-style: none;
    font-size: var(--text-sm);
  }

  .final-centers li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-xs);
  }

</style>
