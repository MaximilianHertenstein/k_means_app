<script lang="ts">
  import type { AssignmentResult, DistanceCell } from './kmeans';
  import { formatCoord, formatNumber } from './kmeans';
  import { clusterColor } from './palette';
  import MathFormula from './MathFormula.svelte';
  import { distanceFormulaTex } from './tex';

  interface Props {
    result: AssignmentResult;
    label?: string;
  }

  let { result, label = 'Abstandstabelle' }: Props = $props();

  function formula(cell: DistanceCell): string {
    return cell.terms
      .map((term) => `(${formatNumber(term.a)} − ${formatNumber(term.b)})²`)
      .join(' + ');
  }

  function arithmetic(cell: DistanceCell): string {
    if (cell.terms.length === 1) return `= ${formatNumber(cell.value)}`;
    return `= ${cell.terms.map((term) => formatNumber(term.squared)).join(' + ')} = ${formatNumber(cell.value)}`;
  }
</script>

<p class="formula-note">
  <MathFormula tex={distanceFormulaTex(result.centers[0]?.length ?? 1)} />
  <span class="formula-caption">
    Der kleinste Wert bestimmt das Cluster. Die getönte und umrandete Fläche ist das Minimum.
  </span>
</p>

<p class="table-hint">Die Tabelle ist breit: bei schmalem Fenster seitlich scrollen.</p>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="table-scroll" tabindex="0" role="region" aria-label={label}>
  <table>
    <caption class="visually-hidden">{label}</caption>
    <thead>
      <tr>
        <th scope="col" class="point-head">Punkt</th>
        {#each result.centers as center, centerIndex}
          <th scope="col" style={`--cluster: ${clusterColor(centerIndex)}`}>
            <span class="cluster-head">
              <span class="swatch" aria-hidden="true"></span>
              C{centerIndex + 1}
            </span>
            <span class="center-coord">{formatCoord(center)}</span>
          </th>
        {/each}
        <th scope="col" class="choice-head">Zuordnung</th>
      </tr>
    </thead>
    <tbody>
      {#each result.rows as row (row.pointIndex)}
        <tr>
          <th scope="row" class="point-cell">
            <span class="point-name">P{row.pointIndex + 1}</span>
            <span class="point-coord">{formatCoord(row.cells[0].terms.map((term) => term.a))}</span>
          </th>
          {#each row.cells as cell (cell.centerIndex)}
            <td
              class:is-min={cell.isMinimum}
              class:is-chosen={cell.isChosen}
              style={`--cluster: ${clusterColor(cell.centerIndex)}`}
            >
              <span class="formula">{formula(cell)}</span>
              <span class="arithmetic">{arithmetic(cell)}</span>
              {#if cell.isChosen}
                <span class="visually-hidden">Minimum</span>
              {:else if cell.isMinimum}
                <span class="min-tag">gleichauf</span>
              {/if}
            </td>
          {/each}
          <td class="choice-cell">
            <span class="choice">
              <span class="swatch" style={`background: ${clusterColor(row.chosenCenter)}`} aria-hidden="true"></span>
              C{row.chosenCenter + 1}
            </span>
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<div class="mobile-cards" aria-label={label}>
  {#each result.rows as row (row.pointIndex)}
    <article class="mobile-card">
      <header class="mobile-card-head">
        <span class="point-name">P{row.pointIndex + 1}</span>
        <span class="point-coord">{formatCoord(row.cells[0].terms.map((term) => term.a))}</span>
        <span class="mobile-choice">
          <span class="swatch" style={`background: ${clusterColor(row.chosenCenter)}`} aria-hidden="true"></span>
          → C{row.chosenCenter + 1}
        </span>
      </header>
      <div class="mobile-options">
        {#each row.cells as cell (cell.centerIndex)}
          <div
            class="mobile-option"
            class:is-min={cell.isMinimum}
            class:is-chosen={cell.isChosen}
            style={`--cluster: ${clusterColor(cell.centerIndex)}`}
          >
            <span class="mobile-option-head">
              <span class="swatch" aria-hidden="true"></span>
              C{cell.centerIndex + 1}
            </span>
            <span class="formula">{formula(cell)}</span>
            <span class="arithmetic">{arithmetic(cell)}</span>
            {#if cell.isChosen}
              <span class="visually-hidden">Minimum</span>
            {:else if cell.isMinimum}
              <span class="min-tag">gleichauf</span>
            {/if}
          </div>
        {/each}
      </div>
    </article>
  {/each}
</div>

{#if result.hasTie}
  <p class="tie-note">
    Bei gleichem quadriertem Abstand entscheidet die kleinere Clusternummer. Die betroffenen Zellen sind als
    „gleichauf“ markiert; zugeordnet wird der erste Mittelpunkt.
  </p>
{/if}

<style>
  .formula-note {
    margin-bottom: var(--space-sm);
    max-width: none;
    color: var(--color-ink-2);
  }

  .formula-caption {
    display: block;
    margin-top: var(--space-3xs);
    font-family: var(--font-body);
    font-size: var(--text-xs);
    line-height: 1.4;
    color: var(--color-muted);
  }

  .table-scroll {
    max-width: 100%;
    overflow-x: auto;
    outline: 2px solid transparent;
    outline-offset: 2px;
  }

  .table-scroll:focus-visible {
    outline-color: var(--color-focus);
  }

  table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    font-family: var(--font-outlier);
    font-size: 0.875rem;
    font-variant-numeric: tabular-nums;
    line-height: 1.4;
  }

  thead th {
    padding: var(--space-xs) var(--space-sm) var(--space-sm);
    border-bottom: var(--rule-bar) solid var(--color-rule-2);
    text-align: left;
    vertical-align: bottom;
    white-space: nowrap;
    color: var(--color-muted);
    font-family: var(--font-body);
    font-weight: 500;
  }

  .cluster-head {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2xs);
    color: var(--color-ink);
  }

  .center-coord {
    display: block;
    margin-top: var(--space-3xs);
    color: var(--color-muted);
    font-family: var(--font-outlier);
    font-size: 12px;
  }

  .swatch {
    width: 7px;
    height: 7px;
    flex: 0 0 auto;
    background: var(--cluster);
    border-radius: 1px;
  }

  tbody th,
  tbody td {
    padding: var(--space-xs) var(--space-sm);
    border-top: var(--rule-hair) solid var(--color-rule);
    vertical-align: top;
  }

  .point-head,
  .point-cell {
    position: sticky;
    left: 0;
    z-index: 1;
    min-width: 6.5rem;
    background: var(--color-sheet);
  }

  .point-head {
    z-index: 2;
  }

  .point-name {
    display: block;
    font-weight: 500;
    color: var(--color-ink);
  }

  .point-coord {
    display: block;
    margin-top: var(--space-3xs);
    color: var(--color-muted);
    font-size: 12px;
  }

  td {
    min-width: 10.75rem;
  }

  td.is-min {
    background: color-mix(in oklab, var(--cluster) 7%, var(--color-sheet));
  }

  td.is-chosen {
    background: color-mix(in oklab, var(--cluster) 11%, var(--color-sheet));
    box-shadow: inset 0 0 0 1px var(--cluster);
  }

  .formula {
    display: block;
    color: var(--color-ink-2);
    overflow-wrap: anywhere;
  }

  .arithmetic {
    display: block;
    margin-top: var(--space-3xs);
    color: var(--color-ink);
    font-weight: 500;
  }

  .min-tag {
    display: inline-block;
    margin-top: var(--space-2xs);
    padding: var(--space-3xs) var(--space-2xs);
    border: 1px solid var(--color-rule-2);
    border-radius: 2px;
    font-family: var(--font-body);
    font-size: 12px;
    line-height: 1.4;
    color: var(--color-ink-2);
  }

  .choice-head,
  .choice-cell {
    min-width: 6rem;
    white-space: nowrap;
  }

  .choice {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2xs);
    font-weight: 500;
    color: var(--color-ink);
  }

  .tie-note {
    margin-top: var(--space-sm);
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

  .table-hint {
    display: none;
    margin-bottom: var(--space-xs);
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

  @media (min-width: 48.01rem) and (max-width: 75rem) {
    .table-hint {
      display: block;
    }
  }

  .mobile-cards {
    display: none;
  }

  @media (max-width: 48rem) {
    .table-scroll {
      display: none;
    }

    .mobile-cards {
      display: grid;
      gap: var(--space-sm);
      margin-top: var(--space-sm);
    }

    .mobile-card {
      padding-top: var(--space-xs);
      border-top: var(--rule-bar) solid var(--color-rule-2);
    }

    .mobile-card-head {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: var(--space-2xs) var(--space-xs);
    }

    .mobile-card-head .point-name {
      font-size: var(--text-sm);
    }

    .mobile-card-head .point-coord {
      font-size: 12px;
    }

    .mobile-choice {
      display: inline-flex;
      align-items: baseline;
      gap: var(--space-2xs);
      margin-left: auto;
      font-family: var(--font-outlier);
      font-size: 12px;
      font-weight: 500;
      color: var(--color-ink);
    }

    .mobile-options {
      display: grid;
      gap: 0;
      margin-top: var(--space-2xs);
    }

    .mobile-option {
      display: grid;
      grid-template-columns: 4.25rem minmax(0, 1fr);
      column-gap: var(--space-xs);
      align-items: baseline;
      padding: var(--space-xs);
      border-top: var(--rule-hair) solid var(--color-rule);
    }

    .mobile-option.is-min {
      background: color-mix(in oklab, var(--cluster) 7%, var(--color-sheet));
    }

    .mobile-option.is-chosen {
      background: color-mix(in oklab, var(--cluster) 11%, var(--color-sheet));
      box-shadow: inset 0 0 0 1px var(--cluster);
    }

    .mobile-option-head {
      grid-row: 1 / span 3;
      display: inline-flex;
      align-items: baseline;
      gap: var(--space-2xs);
      font-family: var(--font-body);
      font-size: var(--text-xs);
      color: var(--color-muted);
    }

    .mobile-option .formula,
    .mobile-option .arithmetic {
      grid-column: 2;
      font-size: 12px;
    }

    .mobile-option .min-tag {
      grid-column: 2;
      justify-self: start;
    }
  }
</style>
