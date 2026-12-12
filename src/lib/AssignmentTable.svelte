<script lang="ts">
  import type { AssignmentResult, DistanceCell } from './kmeans';
  import { formatCoord, formatNumber } from './kmeans';
  import { clusterColor } from './palette';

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
  {#if (result.centers[0]?.length ?? 0) === 1}
    d²(p, c) = (p<sub>1</sub> − c<sub>1</sub>)²
  {:else if (result.centers[0]?.length ?? 0) === 2}
    d²(p, c) = (p<sub>1</sub> − c<sub>1</sub>)² + (p<sub>2</sub> − c<sub>2</sub>)²
  {:else}
    d²(p, c) = (p<sub>1</sub> − c<sub>1</sub>)² + … + (p<sub>{result.centers[0]?.length ?? 0}</sub> − c<sub>{result.centers[0]?.length ?? 0}</sub>)²
  {/if}
  <span class="formula-caption">Der kleinste Wert bestimmt das Cluster.</span>
</p>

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
                <span class="min-tag">Minimum</span>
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

{#if result.hasTie}
  <p class="tie-note">
    Bei gleichem quadriertem Abstand entscheidet die kleinere Clusternummer. Die betroffenen Zellen sind als
    „gleichauf“ markiert; zugeordnet wird der erste Mittelpunkt.
  </p>
{/if}

<style>
  .formula-note {
    margin-bottom: var(--space-sm);
    font-family: var(--font-outlier);
    font-size: var(--text-xs);
    color: var(--color-ink-2);
    max-width: none;
  }

  .formula-caption {
    display: block;
    margin-top: var(--space-2xs);
    font-family: var(--font-body);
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
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
    line-height: 1.35;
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
    font-size: 11px;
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
    font-size: 11px;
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
    font-size: 11px;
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
</style>
