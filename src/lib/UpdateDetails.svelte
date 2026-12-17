<script lang="ts">
  import type { Point, UpdateResult } from './kmeans';
  import { formatCoord } from './kmeans';
  import { clusterColor } from './palette';
  import MathFormula from './MathFormula.svelte';
  import { meanEquationTex, meanFormulaTex } from './tex';

  interface Props {
    update: UpdateResult;
    points: Point[];
  }

  let { update, points }: Props = $props();
</script>

<p class="sum-formula"><MathFormula tex={meanFormulaTex} /></p>

<div class="mean-list" class:one-dimensional={points[0].length === 1}>
  {#each update.calculations as calculation (calculation.clusterIndex)}
    <section class="mean-block" style={`--cluster: ${clusterColor(calculation.clusterIndex)}`}>
      <header class="block-head">
        <h4>C{calculation.clusterIndex + 1}</h4>
        <span class="member-count">{calculation.count} {calculation.count === 1 ? 'Punkt' : 'Punkte'}</span>
        {#if calculation.unchanged && !calculation.empty}
          <span class="state-tag">unverändert</span>
        {/if}
      </header>

      {#if calculation.empty}
        <p class="empty-note">
          Keine Punkte zugeordnet. Der Mittelpunkt bleibt unverändert bei
          <span class="mono">{formatCoord(calculation.means)}</span>.
        </p>
      {:else}
        <div class="mean-formulas">
          {#each calculation.sums as _sum, dimensionIndex}
            <div class="mean-equation">
              <MathFormula
                size="large"
                tex={meanEquationTex(
                  calculation.sums.length === 1 ? 'c' : `x_{${dimensionIndex + 1}}`,
                  calculation.memberIndices.map((pointIndex) => points[pointIndex][dimensionIndex]),
                  calculation.count,
                  calculation.means[dimensionIndex],
                )}
              />
            </div>
          {/each}
        </div>
        <p class="members">
          {#each calculation.memberIndices as pointIndex, index}
            P{pointIndex + 1}{#if points[pointIndex].length > 1}&#160;{formatCoord(points[pointIndex])}{/if}{#if index < calculation.memberIndices.length - 1}{', '}{/if}
          {/each}
        </p>
      {/if}
    </section>
  {/each}
</div>

<style>
  .sum-formula {
    margin-bottom: var(--space-sm);
    padding-bottom: var(--space-xs);
    border-bottom: var(--rule-hair) solid var(--color-rule);
    overflow-x: auto;
    scrollbar-width: thin;
  }

  .mean-list {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-lg);
    min-width: 0;
  }

  .mean-block {
    width: 100%;
  }

  .one-dimensional .mean-block {
    width: max-content;
    max-width: 100%;
    flex-grow: 1;
  }

  .block-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-2xs) var(--space-sm);
    min-width: 0;
  }

  h4 {
    margin: 0;
    font-family: var(--font-display);
    font-size: var(--text-title);
    font-weight: 600;
    line-height: 1.2;
    color: var(--cluster);
  }

  .state-tag,
  .member-count {
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

  .members {
    margin-top: var(--space-xs);
    max-width: none;
    font-size: var(--text-xs);
    color: var(--color-ink-2);
    line-height: 1.6;
    overflow-wrap: anywhere;
  }

  .mono {
    font-family: var(--font-outlier);
    font-variant-numeric: tabular-nums;
  }

  .mean-formulas {
    margin-top: var(--space-xs);
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-2xs);
    min-width: 0;
  }

  .mean-equation {
    width: 100%;
    min-width: 0;
    max-width: 100%;
    overflow-x: auto;
    overscroll-behavior-inline: contain;
    padding: var(--space-2xs) 0;
    scrollbar-width: thin;
  }

  .empty-note {
    margin-top: var(--space-xs);
    max-width: none;
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

</style>
