<script lang="ts">
  import type { Point, UpdateResult } from './kmeans';
  import { axisLabel, formatCoord, formatNumber } from './kmeans';
  import { clusterColor } from './palette';

  interface Props {
    update: UpdateResult;
    points: Point[];
    showComparison?: boolean;
  }

  let { update, points, showComparison = true }: Props = $props();
</script>

<div class="mean-list">
  {#each update.calculations as calculation (calculation.clusterIndex)}
    <section class="mean-block" style={`--cluster: ${clusterColor(calculation.clusterIndex)}`}>
      <header class="block-head">
        <span class="swatch" aria-hidden="true"></span>
        <h4>C{calculation.clusterIndex + 1}</h4>
        <span class="old-center">vorher {formatCoord(update.centersBefore[calculation.clusterIndex])}</span>
        <span class="member-count">{calculation.count} {calculation.count === 1 ? 'Punkt' : 'Punkte'}</span>
      </header>

      {#if calculation.empty}
        <p class="empty-note">
          Keine Punkte zugeordnet. Der Mittelpunkt bleibt unverändert bei
          <span class="mono">{formatCoord(calculation.means)}</span>.
        </p>
      {:else}
        <p class="members">
          <span class="members-label">Zugeordnet:</span>
          {#each calculation.memberIndices as pointIndex, index}
            <span class="member">P{pointIndex + 1} <span class="mono">{formatCoord(points[pointIndex])}</span></span>{#if index < calculation.memberIndices.length - 1}<span class="comma">,</span>{/if}
          {/each}
        </p>

        <div class="mean-formulas">
          {#each calculation.sums as sum, dimensionIndex}
            <div class="mean-line">
              <span class="axis">{axisLabel(dimensionIndex)}</span>
              <span class="equals">=</span>
              <span class="sum">
                ({calculation.memberIndices.map((pointIndex) => formatNumber(points[pointIndex][dimensionIndex])).join(' + ')})
              </span>
              <span class="divisor">/ {calculation.count}</span>
              <span class="equals">=</span>
              <span class="mean-value">{formatNumber(calculation.means[dimensionIndex])}</span>
            </div>
          {/each}
        </div>
      {/if}

      <footer class="block-foot">
        <span class="new-center">C{calculation.clusterIndex + 1} neu: <span class="mono">{formatCoord(calculation.means)}</span></span>
        {#if calculation.unchanged}
          <span class="state-tag">unverändert</span>
        {:else}
          <span class="state-tag state-tag--moved">verschoben</span>
        {/if}
      </footer>
    </section>
  {/each}
</div>

{#if showComparison}
  <div class="comparison">
    <p class="comparison-title">Vergleich mit den bisherigen Mittelpunkten</p>
    <ul>
      {#each update.calculations as calculation (calculation.clusterIndex)}
        <li>
          <span class="comparison-name">C{calculation.clusterIndex + 1}</span>
          <span class="mono">{formatCoord(update.centersBefore[calculation.clusterIndex])}</span>
          <span class="arrow" aria-label="wird zu">→</span>
          <span class="mono">{formatCoord(calculation.means)}</span>
          {#if calculation.unchanged}<span class="quiet">unverändert</span>{/if}
        </li>
      {/each}
    </ul>
  </div>
{/if}

<style>
  .mean-list {
    display: grid;
  }

  .mean-block {
    padding: var(--space-sm) 0 var(--space-sm) var(--space-md);
    border-left: 2px solid var(--cluster);
    border-top: var(--rule-hair) solid var(--color-rule);
  }

  .mean-block:first-child {
    border-top: 0;
    padding-top: 0;
  }

  .block-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-2xs) var(--space-sm);
  }

  h4 {
    margin: 0;
    font-family: var(--font-display);
    font-size: var(--text-md);
    font-weight: 600;
    line-height: 1.2;
    color: var(--color-ink);
  }

  .swatch {
    width: 8px;
    height: 8px;
    align-self: center;
    background: var(--cluster);
    border-radius: 1px;
  }

  .old-center,
  .member-count {
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

  .member-count {
    margin-left: auto;
    font-family: var(--font-outlier);
  }

  .members {
    margin-top: var(--space-xs);
    max-width: none;
    font-size: var(--text-xs);
    color: var(--color-ink-2);
    line-height: 1.6;
  }

  .members-label {
    color: var(--color-muted);
    margin-right: var(--space-2xs);
  }

  .member {
    white-space: nowrap;
  }

  .comma {
    margin-right: var(--space-3xs);
  }

  .mono {
    font-family: var(--font-outlier);
    font-variant-numeric: tabular-nums;
  }

  .mean-formulas {
    margin-top: var(--space-xs);
    display: grid;
    gap: 2px;
  }

  .mean-line {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-2xs);
    font-family: var(--font-outlier);
    font-size: var(--text-xs);
    color: var(--color-ink-2);
    font-variant-numeric: tabular-nums;
  }

  .axis {
    min-width: 1.5rem;
    color: var(--color-muted);
  }

  .equals {
    color: var(--color-muted);
  }

  .sum {
    color: var(--color-ink);
  }

  .mean-value {
    font-weight: 500;
    color: var(--color-ink);
  }

  .block-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-sm);
    margin-top: var(--space-xs);
  }

  .new-center {
    font-size: var(--text-sm);
    color: var(--color-ink);
  }

  .state-tag {
    padding: var(--space-3xs) var(--space-2xs);
    border: 1px solid var(--color-rule);
    border-radius: 2px;
    font-family: var(--font-body);
    font-size: 11px;
    color: var(--color-muted);
  }

  .state-tag--moved {
    border-color: var(--cluster);
    color: var(--color-ink);
  }

  .empty-note {
    margin-top: var(--space-xs);
    max-width: none;
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

  .comparison {
    margin-top: var(--space-md);
    padding-top: var(--space-sm);
    border-top: var(--rule-hair) solid var(--color-rule);
  }

  .comparison-title {
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

  ul {
    list-style: none;
    padding: 0;
    margin: var(--space-2xs) 0 0;
    display: grid;
    gap: 2px;
    font-size: var(--text-xs);
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-xs);
    color: var(--color-ink-2);
  }

  .comparison-name {
    min-width: 1.5rem;
    font-weight: 500;
    color: var(--color-ink);
  }

  .arrow {
    color: var(--color-muted);
  }

  .quiet {
    color: var(--color-muted);
  }
</style>
