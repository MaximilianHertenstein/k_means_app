<script lang="ts">
  import type { AssignmentResult, DistanceCell } from './kmeans';
  import { formatCoord, formatNumber, isDistanceRounded, isRounded } from './kmeans';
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
      .map(({ a, b }) => `(${formatNumber(a)} − ${b < 0 ? `(${formatNumber(b)})` : formatNumber(b)})²`)
      .join(' + ');
  }

  function arithmetic(cell: DistanceCell): string {
    const rounded = cell.terms.some((term) =>
      isRounded(term.a) || isRounded(term.b) || isDistanceRounded(term.squared, [term]));
    const total = `${rounded || isDistanceRounded(cell.value, cell.terms) ? '≈' : '='} ${formatNumber(cell.value)}`;
    if (cell.terms.length === 1) return total;
    return `${rounded ? '≈' : '='} ${cell.terms.map((term) => formatNumber(term.squared)).join(' + ')} ${total}`;
  }
</script>

<p class="formula-note">
  <MathFormula tex={distanceFormulaTex(result.centers[0]?.length ?? 1)} />
</p>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="table-scroll" tabindex="0" role="region" aria-label={label}>
  <table class:one-dimensional={result.centers[0].length === 1}>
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
      <footer class="mobile-choice">
        <span class="swatch" style={`background: ${clusterColor(row.chosenCenter)}`} aria-hidden="true"></span>
        → C{row.chosenCenter + 1}
      </footer>
    </article>
  {/each}
</div>

{#if result.hasTie}
  <p class="tie-note">
    Bei gleichem Abstand gewinnt die kleinere Clusternummer.
  </p>
{/if}

<style>
  .formula-note {
    margin-bottom: var(--space-sm);
    max-width: none;
    color: var(--color-ink-2);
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
    font-size: var(--text-sm);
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
    font-size: var(--text-xs);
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
    text-align: left;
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
    font-size: var(--text-xs);
  }

  td {
    min-width: 10rem;
  }

  .one-dimensional .formula, .one-dimensional .arithmetic,
  .one-dimensional .point-name, .one-dimensional .point-coord,
  .one-dimensional .center-coord {
    display: inline;
    margin: 0;
  }

  td.is-min {
    background: color-mix(in oklab, var(--cluster) 7%, var(--color-sheet));
  }

  td.is-chosen {
    background: color-mix(in srgb, var(--cluster) 16%, var(--color-sheet));
    outline: 2px solid var(--cluster);
    outline-offset: -2px;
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
    font-weight: 650;
  }

  .min-tag {
    display: inline-block;
    margin-top: var(--space-2xs);
    padding: var(--space-3xs) var(--space-2xs);
    border: 1px solid var(--color-rule-2);
    border-radius: 2px;
    font-family: var(--font-body);
    font-size: var(--text-xs);
    line-height: 1.4;
    color: var(--color-ink-2);
  }

  .tie-note {
    margin-top: var(--space-sm);
    font-size: var(--text-xs);
    color: var(--color-muted);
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

    .mobile-choice {
      display: flex;
      align-items: center;
      gap: var(--space-2xs);
      margin-top: var(--space-2xs);
      padding-top: var(--space-2xs);
      border-top: var(--rule-hair) solid var(--color-rule);
      font-family: var(--font-outlier);
      font-size: var(--text-xs);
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
      grid-template-columns: 3rem minmax(0, 1fr);
      column-gap: var(--space-xs);
      align-items: baseline;
      padding: var(--space-xs);
      border-top: var(--rule-hair) solid var(--color-rule);
    }

    .mobile-option.is-min {
      background: color-mix(in oklab, var(--cluster) 7%, var(--color-sheet));
    }

    .mobile-option.is-chosen {
      background: color-mix(in srgb, var(--cluster) 16%, var(--color-sheet));
      outline: 2px solid var(--cluster);
      outline-offset: -2px;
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
      font-size: var(--text-xs);
    }

    .mobile-option .min-tag {
      grid-column: 2;
      justify-self: start;
    }
  }
</style>
