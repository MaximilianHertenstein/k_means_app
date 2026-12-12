<script lang="ts">
  import type { AssignmentResult, InitInfo, IterationRecord, Point } from './kmeans';
  import { formatCoord } from './kmeans';
  import { clusterColor } from './palette';
  import AssignmentTable from './AssignmentTable.svelte';
  import ClusterMembership from './ClusterMembership.svelte';
  import UpdateDetails from './UpdateDetails.svelte';

  interface Props {
    stage: 'setup' | 'init' | 'run' | 'done';
    points: Point[];
    totalPointCount: number;
    centers: Point[];
    init: InitInfo | null;
    pending: AssignmentResult | null;
    history: IterationRecord[];
    converged: boolean;
    limitReached: boolean;
    clusterCount: number;
  }

  let {
    stage,
    points,
    totalPointCount,
    centers,
    init,
    pending,
    history,
    converged,
    limitReached,
    clusterCount,
  }: Props = $props();

  const latest = $derived(history.length > 0 ? history[history.length - 1] : null);
  const older = $derived(pending ? history : history.slice(0, -1));

  function methodText(info: InitInfo | null): string {
    if (!info) return '';
    if (info.method === 'manual') return 'Manuell gesetzt.';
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
</script>

<section class="panel protocol" aria-labelledby="protocol-title">
  <header class="panel-head">
    <div>
      <h2 id="protocol-title" tabindex="-1">Rechenprotokoll</h2>
      <p class="panel-sub">Jeder Abstand und jeder neue Mittelpunkt als Rechnung.</p>
    </div>
    <p class="panel-meta">
      <span>
        {points.length === totalPointCount
          ? `${points.length} Punkte`
          : `${points.length} von ${totalPointCount} gültig`}
      </span>
      <span>{clusterCount} Cluster</span>
      {#if history.length > 0}<span>{history.length} {history.length === 1 ? 'Iteration' : 'Iterationen'}</span>{/if}
    </p>
  </header>

  {#if stage === 'setup'}
    <p class="empty-state">
      Noch keine Berechnung. Lege im Eingabebereich die Datenpunkte und k fest; danach erscheinen hier die
      Startwerte und die Abstandstabelle.
    </p>
  {:else if init}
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
      {#if stage === 'init'}
        <p class="init-note">Diese Werte lassen sich im Eingabebereich oder direkt im Diagramm ändern.</p>
      {/if}
    </div>

    {#if stage !== 'init'}
      {#if pending}
        <div class="step-block current">
          <div class="step-head">
            <h3>Iteration {pending.iteration}: Zuordnung</h3>
            <span class="step-tag">aktueller Schritt</span>
          </div>
          <ClusterMembership points={points} centers={pending.centers} assignments={pending.assignments} />
          <h4 class="calculation-heading">Abstandsrechnung je Punkt</h4>
          <AssignmentTable result={pending} label={`Abstandstabelle Iteration ${pending.iteration}`} />
          <p class="step-note">
            Die Mittelpunkte sind in diesem Schritt noch nicht neu berechnet. Der nächste Schritt bildet die
            Mittelwerte der farbig markierten Cluster.
          </p>
        </div>
      {/if}

      {#if !pending && !latest}
        <p class="empty-state">
          Die Startwerte stehen. Wähle „Punkte zuordnen“, um die quadrierten Abstände zu berechnen.
        </p>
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
              <ClusterMembership
                points={points}
                centers={latest.assignment.centers}
                assignments={latest.assignment.assignments}
              />
              <h4 class="calculation-heading">Abstandsrechnung je Punkt</h4>
              <AssignmentTable
                result={latest.assignment}
                label={`Abstandstabelle Iteration ${latest.number}`}
              />
            </div>
            <div class="step-block">
              <h3>2. Mittelpunkte</h3>
              <UpdateDetails update={latest.update} points={points} />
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
                  <ClusterMembership
                    points={points}
                    centers={record.assignment.centers}
                    assignments={record.assignment.assignments}
                  />
                  <h4 class="calculation-heading">Abstandsrechnung je Punkt</h4>
                  <AssignmentTable
                    result={record.assignment}
                    label={`Abstandstabelle Iteration ${record.number}`}
                  />
                </div>
                <div class="step-block">
                  <h3>2. Mittelpunkte</h3>
                  <UpdateDetails update={record.update} points={points} />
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

  .panel-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-sm) var(--space-lg);
    padding-bottom: var(--space-sm);
    border-bottom: var(--rule-hair) solid var(--color-rule);
  }

  h2 {
    font-size: var(--text-section);
    line-height: 1.15;
    text-wrap: balance;
  }

  h2:focus-visible {
    outline: 2px solid var(--color-focus);
    outline-offset: var(--space-2xs);
  }

  .panel-sub {
    margin-top: var(--space-3xs);
    max-width: 55ch;
    color: var(--color-muted);
    font-size: var(--text-sm);
  }

  .panel-meta {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-xs);
    font-family: var(--font-outlier);
    font-size: var(--text-xs);
    color: var(--color-muted);
    font-variant-numeric: tabular-nums;
  }

  .panel-meta span + span::before {
    content: "·";
    margin-right: var(--space-xs);
    color: var(--color-rule-2);
  }

  .empty-state {
    margin-top: var(--space-md);
    max-width: 62ch;
    color: var(--color-muted);
    font-size: var(--text-sm);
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

  .method,
  .init-note {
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

  .init-note {
    margin-top: var(--space-xs);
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

  .step-note {
    margin-top: var(--space-sm);
    max-width: 64ch;
    font-size: var(--text-xs);
    color: var(--color-muted);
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
