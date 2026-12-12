<script lang="ts">
  import type { Point } from './kmeans';
  import { clusterMembers, formatCoord } from './kmeans';
  import { clusterColor } from './palette';

  interface Props {
    points: Point[];
    centers: Point[];
    assignments: number[];
  }

  let { points, centers, assignments }: Props = $props();

  const members = $derived(clusterMembers(assignments, centers.length));
</script>

<section class="cluster-membership" aria-label="Zuordnung der Punkte zu den Clustern">
  <div class="membership-head">
    <h4>Punkte pro Cluster</h4>
    <span class="membership-meta">{points.length} Punkte, jeder genau einmal zugeordnet</span>
  </div>

  <table>
    <caption class="visually-hidden">Welche Punkte gehören zu welchem Cluster?</caption>
    <thead>
      <tr>
        <th scope="col">Cluster</th>
        <th scope="col">Punkte in diesem Cluster</th>
        <th scope="col" class="count-head">Anzahl</th>
      </tr>
    </thead>
    <tbody>
      {#each centers as center, clusterIndex (clusterIndex)}
        <tr style={`--cluster: ${clusterColor(clusterIndex)}`}>
          <th scope="row">
            <span class="cluster-cell">
              <span class="swatch" aria-hidden="true"></span>
              <span class="cluster-name">C{clusterIndex + 1}</span>
              <span class="cluster-coord">{formatCoord(center)}</span>
            </span>
          </th>
          <td>
            {#if members[clusterIndex].length === 0}
              <span class="empty">Keine Punkte zugeordnet</span>
            {:else}
              <span class="member-chips">
                {#each members[clusterIndex] as pointIndex (pointIndex)}
                  <span class="point-chip" title={`P${pointIndex + 1} ${formatCoord(points[pointIndex])}`}>
                    <span class="chip-dot" aria-hidden="true"></span>
                    P{pointIndex + 1}
                  </span>
                {/each}
              </span>
            {/if}
          </td>
          <td class="count">{members[clusterIndex].length}</td>
        </tr>
      {/each}
    </tbody>
  </table>

  <p class="membership-note">Die Chips nennen die Punktnummern; die Koordinaten stehen in der Abstandstabelle darunter.</p>
</section>

<style>
  .cluster-membership {
    margin: var(--space-sm) 0 var(--space-md);
  }

  .membership-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2xs) var(--space-md);
    margin-bottom: var(--space-xs);
  }

  h4 {
    margin: 0;
    font-family: var(--font-display);
    font-size: var(--text-md);
    font-weight: 600;
    line-height: 1.2;
    color: var(--color-ink);
  }

  .membership-meta {
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

  table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    font-family: var(--font-body);
    font-size: var(--text-xs);
    line-height: 1.4;
  }

  thead th {
    padding: var(--space-2xs) var(--space-sm);
    border-bottom: var(--rule-bar) solid var(--color-rule-2);
    text-align: left;
    font-family: var(--font-body);
    font-weight: 500;
    color: var(--color-muted);
  }

  thead th:first-child {
    padding-left: 0;
  }

  .count-head {
    text-align: right;
  }

  tbody th,
  tbody td {
    padding: var(--space-xs) var(--space-sm);
    border-top: var(--rule-hair) solid var(--color-rule);
    vertical-align: middle;
  }

  tbody th {
    width: 9rem;
    padding-left: 0;
    font-weight: 400;
  }

  .cluster-cell {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2xs);
  }

  .swatch {
    width: 9px;
    height: 9px;
    flex: 0 0 auto;
    background: var(--cluster);
    border-radius: 1px;
  }

  .cluster-name {
    font-family: var(--font-display);
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--color-ink);
  }

  .cluster-coord {
    font-family: var(--font-outlier);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--color-muted);
    white-space: nowrap;
  }

  .member-chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2xs);
  }

  .point-chip {
    display: inline-flex;
    align-items: center;
    gap: var(--space-3xs);
    padding: var(--space-3xs) var(--space-xs);
    border: 1px solid color-mix(in oklab, var(--cluster) 45%, var(--color-rule));
    border-radius: var(--radius-pill);
    background: color-mix(in oklab, var(--cluster) 7%, var(--color-sheet));
    font-family: var(--font-outlier);
    font-size: 0.8125rem;
    font-variant-numeric: tabular-nums;
    color: var(--color-ink);
    white-space: nowrap;
  }

  .chip-dot {
    width: 6px;
    height: 6px;
    background: var(--cluster);
    border-radius: 50%;
  }

  .count {
    text-align: right;
    font-family: var(--font-outlier);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
    color: var(--color-ink);
    white-space: nowrap;
  }

  .empty {
    color: var(--color-muted);
  }

  .membership-note {
    margin-top: var(--space-2xs);
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

  @media (max-width: 36rem) {
    tbody th {
      width: 7.5rem;
    }

    tbody th,
    tbody td {
      padding-inline: var(--space-2xs);
    }
  }
</style>
