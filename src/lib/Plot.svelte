<script lang="ts">
  import type { Point } from './kmeans';
  import { axisLabel, clusterMembers, formatCoord, formatNumber } from './kmeans';
  import { clusterColor } from './palette';

  interface Props {
    dimension: number;
    points: Point[];
    centers: Point[];
    regionCenters?: Point[] | null;
    assignments?: number[] | null;
    editable?: boolean;
    showRegions?: boolean;
    ghostCenters?: Point[] | null;
    ghostLabel?: string;
    showConnections?: boolean;
    iteration?: number;
    onCenterMove?: (index: number, point: Point) => void;
  }

  let {
    dimension,
    points,
    centers,
    regionCenters = null,
    assignments = null,
    editable = false,
    showRegions = true,
    ghostCenters = null,
    ghostLabel = 'alt',
    showConnections = false,
    iteration = 1,
    onCenterMove,
  }: Props = $props();

  let svgElement = $state<SVGSVGElement | null>(null);
  let frameWidth = $state(0);
  let dragging = $state<number | null>(null);
  let frozenDomain = $state<{ x: [number, number]; y: [number, number] } | null>(null);
  let nudgeAnnouncement = $state('');

  const isTwoDimensional = $derived(dimension === 2);
  const WIDTH = $derived(frameWidth > 0 ? Math.min(Math.max(frameWidth, 280), 1100) : 820);
  const compact = $derived(WIDTH < 520);
  const height = $derived(
    isTwoDimensional ? Math.max(300, Math.min(520, Math.round(WIDTH * 0.8))) : compact ? 280 : 300,
  );
  const margin = $derived(
    isTwoDimensional
      ? {
          left: compact ? 42 : 62,
          right: compact ? 18 : 28,
          top: compact ? 24 : 28,
          bottom: compact ? 46 : 54,
        }
      : { left: compact ? 42 : 62, right: compact ? 18 : 28, top: 24, bottom: 24 },
  );
  const plotWidth = $derived(WIDTH - margin.left - margin.right);
  const plotHeight = $derived(height - margin.top - margin.bottom);
  const tickTarget = $derived(compact ? 4 : 6);
  const axisY1D = $derived(height - 112);
  const centerY1D = $derived(height - 54);
  const rowY1D = $derived([0, 1, 2, 3].map((row) => axisY1D - 28 * (row + 1)));
  const yAxisTitleX = $derived(Math.max(14, margin.left - 43));

  function niceAxis(min: number, max: number, targetTicks = 6) {
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      return { min: 0, max: 10, ticks: [0, 2, 4, 6, 8, 10] };
    }

    let low = min;
    let high = max;
    if (Math.abs(high - low) < 1e-9) {
      const padding = Math.max(1, Math.abs(high) * 0.5);
      low -= padding;
      high += padding;
    }

    const padding = (high - low) * 0.06;
    low -= padding;
    high += padding;

    const roughStep = (high - low) / targetTicks;
    const magnitude = 10 ** Math.floor(Math.log10(roughStep));
    const normalized = roughStep / magnitude;
    let step: number;
    if (normalized < 1.5) step = 1;
    else if (normalized < 2.25) step = 2;
    else if (normalized < 3) step = 2.5;
    else if (normalized < 7.5) step = 5;
    else step = 10;
    step *= magnitude;

    const start = Math.floor(low / step) * step;
    const end = Math.ceil(high / step) * step;
    const ticks: number[] = [];
    for (let value = start; value <= end + step / 2; value += step) {
      ticks.push(Math.abs(value) < step / 1000 ? 0 : value);
    }

    return {
      min: ticks[0],
      max: ticks[ticks.length - 1],
      ticks,
    };
  }

  const geometry = $derived.by(() => {
    const allX: number[] = [];
    const allY: number[] = [];
    for (const point of points) {
      allX.push(point[0]);
      if (dimension === 2) allY.push(point[1]);
    }
    for (const center of centers) {
      allX.push(center[0]);
      if (dimension === 2) allY.push(center[1]);
    }
    for (const center of ghostCenters ?? []) {
      allX.push(center[0]);
      if (dimension === 2) allY.push(center[1]);
    }

    const xAxis = frozenDomain
      ? { min: frozenDomain.x[0], max: frozenDomain.x[1], ticks: [] as number[] }
      : niceAxis(Math.min(...allX), Math.max(...allX), tickTarget);
    const yAxis = frozenDomain
      ? { min: frozenDomain.y[0], max: frozenDomain.y[1], ticks: [] as number[] }
      : dimension === 2
        ? niceAxis(Math.min(...allY), Math.max(...allY), tickTarget)
        : { min: 0, max: 1, ticks: [] as number[] };

    if (frozenDomain) {
      xAxis.ticks = [];
      const roughX = (xAxis.max - xAxis.min) / tickTarget;
      for (let i = 0; i <= tickTarget; i += 1) xAxis.ticks.push(xAxis.min + roughX * i);
      if (dimension === 2) {
        const roughY = (yAxis.max - yAxis.min) / Math.max(3, tickTarget - 1);
        for (let i = 0; i <= Math.max(3, tickTarget - 1); i += 1) {
          yAxis.ticks.push(yAxis.min + roughY * i);
        }
      }
    }

    return { xAxis, yAxis };
  });

  function scaleX(value: number): number {
    const { min, max } = geometry.xAxis;
    return margin.left + ((value - min) / (max - min || 1)) * plotWidth;
  }

  function scaleY(value: number): number {
    const { min, max } = geometry.yAxis;
    return margin.top + plotHeight - ((value - min) / (max - min || 1)) * plotHeight;
  }

  function invertX(pixel: number): number {
    const { min, max } = geometry.xAxis;
    return min + ((pixel - margin.left) / plotWidth) * (max - min);
  }

  function invertY(pixel: number): number {
    const { min, max } = geometry.yAxis;
    return min + ((margin.top + plotHeight - pixel) / plotHeight) * (max - min);
  }

  const members = $derived(clusterMembers(assignments, centers.length));
  const pointPositions = $derived.by(() => {
    if (isTwoDimensional) {
      return points.map((point) => ({ x: scaleX(point[0]), y: scaleY(point[1]) }));
    }

    const sorted = points
      .map((point, index) => ({ value: point[0], index }))
      .sort((a, b) => a.value - b.value);
    const lastX = [-Infinity, -Infinity, -Infinity, -Infinity];
    const rows = Array.from({ length: points.length }, () => 0);

    for (const item of sorted) {
      const pixelX = scaleX(item.value);
      let row = 0;
      while (row < rowY1D.length - 1 && pixelX - lastX[row] < 27) row += 1;
      rows[item.index] = row;
      lastX[row] = pixelX;
    }

    return points.map((point, index) => ({ x: scaleX(point[0]), y: rowY1D[rows[index]] }));
  });

  const centerPositions = $derived(
    centers.map((center) => ({
      x: scaleX(center[0]),
      y: isTwoDimensional ? scaleY(center[1]) : centerY1D,
    })),
  );

  const regionSource = $derived(regionCenters && regionCenters.length > 0 ? regionCenters : centers);
  const regionPositions = $derived(
    regionSource.map((center) => ({
      x: scaleX(center[0]),
      y: isTwoDimensional ? scaleY(center[1]) : centerY1D,
    })),
  );

  const ghostPositions = $derived(
    (ghostCenters ?? []).map((center) => ({
      x: scaleX(center[0]),
      y: isTwoDimensional ? scaleY(center[1]) : centerY1D,
    })),
  );

  const clipRect = $derived({
    x: margin.left,
    y: margin.top,
    width: plotWidth,
    height: plotHeight,
  });

  interface Vec {
    x: number;
    y: number;
  }

  function clipPolygon(polygon: Vec[], center: Vec, other: Vec): Vec[] {
    const dx = other.x - center.x;
    const dy = other.y - center.y;
    if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return polygon;

    const midpointX = (center.x + other.x) / 2;
    const midpointY = (center.y + other.y) / 2;
    const inside = (point: Vec) =>
      (point.x - midpointX) * dx + (point.y - midpointY) * dy <= 1e-9;
    const result: Vec[] = [];

    for (let index = 0; index < polygon.length; index += 1) {
      const current = polygon[index];
      const previous = polygon[(index + polygon.length - 1) % polygon.length];
      const currentInside = inside(current);
      const previousInside = inside(previous);

      if (currentInside !== previousInside) {
        const denom =
          (previous.x - current.x) * dx + (previous.y - current.y) * dy;
        if (Math.abs(denom) > 1e-9) {
          const t =
            ((midpointX - current.x) * dx + (midpointY - current.y) * dy) / denom;
          result.push({
            x: current.x + (previous.x - current.x) * t,
            y: current.y + (previous.y - current.y) * t,
          });
        }
      }
      if (currentInside) result.push(current);
    }

    return result;
  }

  const regions = $derived.by(() => {
    if (!showRegions || regionPositions.length === 0) return [];

    if (!isTwoDimensional) {
      const ordered = regionPositions
        .map((position, index) => ({ x: position.x, index }))
        .sort((a, b) => a.x - b.x);
      return ordered.map((entry, orderedIndex) => {
        const previous = ordered[orderedIndex - 1];
        const next = ordered[orderedIndex + 1];
        const left = previous ? (entry.x + previous.x) / 2 : margin.left;
        const right = next ? (entry.x + next.x) / 2 : margin.left + plotWidth;
        return {
          index: entry.index,
          path: `M ${left} ${margin.top} L ${right} ${margin.top} L ${right} ${height - margin.bottom} L ${left} ${height - margin.bottom} Z`,
          label: {
            x: Math.min(right - 18, Math.max(left + 18, (left + right) / 2)),
            y: margin.top + 18,
          },
        };
      });
    }

    return regionPositions.map((center, index) => {
      let polygon: Vec[] = [
        { x: margin.left, y: margin.top },
        { x: margin.left + plotWidth, y: margin.top },
        { x: margin.left + plotWidth, y: margin.top + plotHeight },
        { x: margin.left, y: margin.top + plotHeight },
      ];
      regionPositions.forEach((other, otherIndex) => {
        if (otherIndex !== index) polygon = clipPolygon(polygon, center, other);
      });
      if (polygon.length < 3) return { index, path: '', label: null };
      const centroid = polygon.reduce(
        (sum, vertex) => ({ x: sum.x + vertex.x / polygon.length, y: sum.y + vertex.y / polygon.length }),
        { x: 0, y: 0 },
      );
      return {
        index,
        path: polygon
          .map((point, pointIndex) => `${pointIndex === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
          .join(' ') + ' Z',
        label: {
          x: Math.min(margin.left + plotWidth - 18, Math.max(margin.left + 18, centroid.x)),
          y: Math.min(margin.top + plotHeight - 10, Math.max(margin.top + 22, centroid.y - 22)),
        },
      };
    });
  });

  function pointerPosition(event: PointerEvent): Vec | null {
    if (!svgElement) return null;
    const point = svgElement.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const matrix = svgElement.getScreenCTM();
    if (!matrix) return null;
    const local = point.matrixTransform(matrix.inverse());
    return { x: local.x, y: local.y };
  }

  function startDrag(event: PointerEvent, index: number) {
    if (!editable || !svgElement) return;
    frozenDomain = {
      x: [geometry.xAxis.min, geometry.xAxis.max],
      y: [geometry.yAxis.min, geometry.yAxis.max],
    };
    dragging = index;
    svgElement.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function moveDrag(event: PointerEvent) {
    if (dragging === null || !editable) return;
    const position = pointerPosition(event);
    if (!position) return;

    const x = Math.min(
      Math.max(invertX(Math.min(Math.max(position.x, margin.left), margin.left + plotWidth)), geometry.xAxis.min),
      geometry.xAxis.max,
    );
    const roundedX = Math.round(x * 100) / 100;
    const point = [...centers[dragging]];
    point[0] = roundedX;

    if (isTwoDimensional) {
      const y = Math.min(
        Math.max(invertY(Math.min(Math.max(position.y, margin.top), margin.top + plotHeight)), geometry.yAxis.min),
        geometry.yAxis.max,
      );
      point[1] = Math.round(y * 100) / 100;
    }

    onCenterMove?.(dragging, point);
  }

  function endDrag(event: PointerEvent) {
    if (dragging === null || !svgElement) return;
    if (svgElement.hasPointerCapture(event.pointerId)) {
      svgElement.releasePointerCapture(event.pointerId);
    }
    dragging = null;
    frozenDomain = null;
  }

  function nudgeCenter(event: KeyboardEvent, index: number) {
    if (!editable) return;
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();

    const multiplier = event.shiftKey ? 0.1 : 1;
    const stepX = ((geometry.xAxis.max - geometry.xAxis.min) / 100) * multiplier;
    const stepY = ((geometry.yAxis.max - geometry.yAxis.min) / 100) * multiplier;
    const point = [...centers[index]];

    if (event.key === 'Home') point[0] = geometry.xAxis.min;
    if (event.key === 'End') point[0] = geometry.xAxis.max;
    if (event.key === 'ArrowLeft') point[0] = Math.max(geometry.xAxis.min, point[0] - stepX);
    if (event.key === 'ArrowRight') point[0] = Math.min(geometry.xAxis.max, point[0] + stepX);
    if (isTwoDimensional && event.key === 'ArrowUp') point[1] = Math.min(geometry.yAxis.max, point[1] + stepY);
    if (isTwoDimensional && event.key === 'ArrowDown') point[1] = Math.max(geometry.yAxis.min, point[1] - stepY);

    const updated = point.map((value) => Math.round(value * 100) / 100);
    nudgeAnnouncement = `${centerLabel(index)}: ${formatCoord(updated)}`;
    onCenterMove?.(index, updated);
  }

  function centerLabel(index: number): string {
    return `C${index + 1}`;
  }
</script>

<div class="plot-frame" bind:clientWidth={frameWidth}>
<svg
  bind:this={svgElement}
  class="plot"
  viewBox={`0 0 ${WIDTH} ${height}`}
  role="group"
  aria-label={isTwoDimensional
    ? `Streudiagramm mit ${points.length} Datenpunkten und ${centers.length} Mittelpunkten in der Ebene.`
    : `Zahlenstrahl mit ${points.length} Datenpunkten und ${centers.length} Mittelpunkten.`}
  onpointermove={moveDrag}
  onpointerup={endDrag}
  onpointercancel={endDrag}
>
  <title>
    {isTwoDimensional ? 'Datenpunkte und Clustermittelpunkte in der Ebene' : 'Datenpunkte und Clustermittelpunkte auf einer Achse'}
  </title>

  <defs>
    <marker id="plot-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 0 L 8 4 L 0 8 z" fill="var(--color-muted)" />
    </marker>
    <clipPath id="plot-clip">
      <rect x={clipRect.x} y={clipRect.y} width={clipRect.width} height={clipRect.height} />
    </clipPath>
  </defs>

  <g class="regions" aria-hidden="true">
    {#each regions as region (region.index)}
      {#if region.path}
        <path d={region.path} fill={clusterColor(region.index)} fill-opacity="0.09" />
      {/if}
    {/each}
  </g>

  <g class="region-labels" aria-hidden="true">
    {#each regions as region (region.index)}
      {#if region.label}
        <text x={region.label.x} y={region.label.y} class="region-label" text-anchor="middle">
          C{region.index + 1}
        </text>
      {/if}
    {/each}
  </g>

  {#if isTwoDimensional}
    <g class="grid" aria-hidden="true">
      {#each geometry.xAxis.ticks as tick}
        <line
          x1={scaleX(tick)}
          y1={margin.top}
          x2={scaleX(tick)}
          y2={margin.top + plotHeight}
          class="grid-line"
        />
      {/each}
      {#each geometry.yAxis.ticks as tick}
        <line
          x1={margin.left}
          y1={scaleY(tick)}
          x2={margin.left + plotWidth}
          y2={scaleY(tick)}
          class="grid-line"
        />
      {/each}
    </g>

    <g class="axes" aria-hidden="true">
      <line
        x1={margin.left}
        y1={margin.top + plotHeight}
        x2={margin.left + plotWidth}
        y2={margin.top + plotHeight}
        class="axis-line"
      />
      <line
        x1={margin.left}
        y1={margin.top}
        x2={margin.left}
        y2={margin.top + plotHeight}
        class="axis-line"
      />
      {#each geometry.xAxis.ticks as tick}
        <line
          x1={scaleX(tick)}
          y1={margin.top + plotHeight}
          x2={scaleX(tick)}
          y2={margin.top + plotHeight + 5}
          class="axis-line"
        />
        <text x={scaleX(tick)} y={margin.top + plotHeight + 21} class="axis-text" text-anchor="middle">
          {formatNumber(tick)}
        </text>
      {/each}
      {#each geometry.yAxis.ticks as tick}
        <line
          x1={margin.left - 5}
          y1={scaleY(tick)}
          x2={margin.left}
          y2={scaleY(tick)}
          class="axis-line"
        />
        <text x={margin.left - 10} y={scaleY(tick) + 4} class="axis-text" text-anchor="end">
          {formatNumber(tick)}
        </text>
      {/each}
      <text x={margin.left + plotWidth} y={margin.top + plotHeight + 43} class="axis-title" text-anchor="end">
        {axisLabel(0)}
      </text>
      <text
        x={yAxisTitleX}
        y={margin.top}
        class="axis-title"
        text-anchor="middle"
        transform={`rotate(-90 ${yAxisTitleX} ${margin.top + plotHeight / 2})`}
      >
        {axisLabel(1)}
      </text>
    </g>
  {:else}
    <g class="axes" aria-hidden="true">
      <line x1={margin.left} y1={axisY1D} x2={margin.left + plotWidth} y2={axisY1D} class="axis-line" />
      {#each geometry.xAxis.ticks as tick}
        <line
          x1={scaleX(tick)}
          y1={axisY1D}
          x2={scaleX(tick)}
          y2={axisY1D + 6}
          class="axis-line"
        />
        <text x={scaleX(tick)} y={axisY1D + 24} class="axis-text" text-anchor="middle">
          {formatNumber(tick)}
        </text>
      {/each}
      <text x={margin.left + plotWidth} y={axisY1D + 44} class="axis-title" text-anchor="end">
        x
      </text>
    </g>
  {/if}

  {#if showConnections && assignments && isTwoDimensional}
    <g class="connections" clip-path="url(#plot-clip)" aria-hidden="true">
      {#each points as point, index}
        <line
          x1={pointPositions[index].x}
          y1={pointPositions[index].y}
          x2={centerPositions[assignments[index]]?.x ?? pointPositions[index].x}
          y2={centerPositions[assignments[index]]?.y ?? pointPositions[index].y}
          stroke={clusterColor(assignments[index])}
          class="connection-line"
        />
      {/each}
    </g>
  {/if}

  <g class="ghosts" aria-hidden="true">
    {#each ghostPositions as ghost, index}
      {#if ghostPositions[index]}
        <circle cx={ghost.x} cy={ghost.y} r="7" class="ghost-center" />
        <line
          x1={ghost.x}
          y1={ghost.y}
          x2={centerPositions[index]?.x ?? ghost.x}
          y2={centerPositions[index]?.y ?? ghost.y}
          class="ghost-line"
          marker-end="url(#plot-arrow)"
        />
        <text
          x={ghost.x}
          y={ghost.y - 14}
          class="ghost-label"
          text-anchor="middle"
        >
          C{index + 1} {ghostLabel}
        </text>
      {/if}
    {/each}
  </g>

  <g class="points">
    {#each points as point, index}
      <g class="point" style={`--cluster: ${assignments ? clusterColor(assignments[index]) : 'var(--color-ink-2)'}`}>
        {#if !isTwoDimensional}
          <line
            x1={pointPositions[index].x}
            y1={pointPositions[index].y + 6}
            x2={pointPositions[index].x}
            y2={axisY1D - 6}
            class="point-stem"
          />
        {/if}
        <circle
          cx={pointPositions[index].x}
          cy={pointPositions[index].y}
          r="6"
          class="point-dot"
        >
          <title>P{index + 1} {formatCoord(point)}</title>
        </circle>
        {#if points.length <= 18}
          <text
            x={pointPositions[index].x}
            y={pointPositions[index].y - 10}
            class="point-label"
            text-anchor="middle"
          >
            P{index + 1}
          </text>
        {/if}
      </g>
    {/each}
  </g>

  <g class="centers">
    {#each centers as center, index}
      <g class="center" style={`--cluster: ${clusterColor(index)}`}>
        {#if !isTwoDimensional}
          <line
            x1={centerPositions[index].x}
            y1={margin.top}
            x2={centerPositions[index].x}
            y2={centerY1D - 10}
            class="center-line"
          />
        {/if}

        <g
          class:draggable={editable}
          transform={`translate(${centerPositions[index].x} ${centerPositions[index].y})`}
          role="button"
          tabindex={editable ? 0 : -1}
          aria-disabled={!editable}
          aria-label={`Mittelpunkt ${centerLabel(index)} ${formatCoord(center)}${editable ? ', mit Pfeiltasten verschieben' : ''}`}
          onpointerdown={(event) => startDrag(event, index)}
          onkeydown={(event) => nudgeCenter(event, index)}
        >
          <circle r="22" class="center-hit" />
          <path d="M 0 -8 L 8 0 L 0 8 L -8 0 Z" class="center-diamond" />
          <circle r="2.2" class="center-core" />
          <title>
            {centerLabel(index)} {formatCoord(center)}{editable ? ' · im Diagramm ziehen' : ''}
          </title>
        </g>

        {#if !compact}
          {#if isTwoDimensional}
            <text
              x={centerPositions[index].x + 12}
              y={centerPositions[index].y + 20}
              class="center-label"
              text-anchor="start"
            >
              {centerLabel(index)}
            </text>
          {:else}
            <text
              x={centerPositions[index].x}
              y={centerY1D + 22}
              class="center-label"
              text-anchor="middle"
            >
              {centerLabel(index)}
            </text>
          {/if}
        {/if}
      </g>
    {/each}
  </g>
</svg>
</div>

<p class="visually-hidden" role="status" aria-live="polite">{nudgeAnnouncement}</p>

{#if assignments && iteration > 0 && !showConnections}
  <p class="plot-caption">
    {#if ghostCenters && ghostCenters.length > 0}
      {ghostLabel === 'Start'
        ? 'Gestrichelt: Startwerte. Rauten: Endwerte.'
        : `Punkt- und Regionsfarben: Zuordnung aus Iteration ${iteration}. Gestrichelt: Mittelpunkte vorher.`}
    {:else}
      Farben: Zuordnung aus Iteration {iteration}.
    {/if}
  </p>
{/if}

<style>
  .plot-frame {
    width: 100%;
    min-width: 0;
  }

  .plot {
    width: 100%;
    height: auto;
    overflow: visible;
    user-select: none;
  }

  .grid-line {
    stroke: var(--color-rule);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }

  .axis-line {
    stroke: var(--color-rule-2);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }

  .axis-text,
  .point-label,
  .center-label {
    font-family: var(--font-outlier);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    fill: var(--color-muted);
  }

  .axis-title {
    font-family: var(--font-body);
    font-size: 14px;
    font-style: normal;
    fill: var(--color-muted);
  }

  .axis-title:first-of-type {
    fill: var(--color-ink-2);
  }

  .point-dot {
    fill: var(--cluster);
    stroke: color-mix(in oklab, var(--color-ink) 42%, var(--color-sheet));
    stroke-width: 1;
  }

  .point-stem {
    stroke: var(--cluster);
    stroke-width: 1;
    opacity: 0.42;
  }

  .point-label {
    fill: var(--color-ink-2);
    paint-order: stroke;
    stroke: var(--color-sheet);
    stroke-width: 3px;
    stroke-linejoin: round;
    font-size: 12px;
  }

  .connection-line {
    stroke-width: 1;
    opacity: 0.24;
    vector-effect: non-scaling-stroke;
  }

  .center-line {
    stroke: var(--cluster);
    stroke-width: 1;
    stroke-dasharray: 4 4;
    opacity: 0.55;
    vector-effect: non-scaling-stroke;
  }

  .center-diamond {
    fill: var(--color-sheet);
    stroke: var(--cluster);
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
  }

  .center-core {
    fill: var(--cluster);
  }

  .center-label {
    fill: var(--color-ink);
    font-weight: 500;
    paint-order: stroke;
    stroke: var(--color-sheet);
    stroke-width: 3px;
    stroke-linejoin: round;
  }

  .region-label {
    fill: var(--color-ink-2);
    font-family: var(--font-body);
    font-size: 12px;
    font-weight: 500;
    paint-order: stroke;
    stroke: var(--color-sheet);
    stroke-width: 3px;
    stroke-linejoin: round;
    opacity: 0.85;
  }

  .ghost-label {
    fill: var(--color-muted);
    font-family: var(--font-outlier);
    font-size: 11px;
    paint-order: stroke;
    stroke: var(--color-sheet);
    stroke-width: 3px;
    stroke-linejoin: round;
  }

  .center-hit {
    fill: transparent;
    pointer-events: all;
  }

  .draggable .center-hit {
    cursor: grab;
    touch-action: none;
  }

  .draggable:active .center-hit {
    cursor: grabbing;
  }

  .center:focus-visible {
    outline: 2px solid var(--color-focus);
    outline-offset: 2px;
  }

  .center:focus-visible .center-hit {
    stroke: var(--color-focus);
    stroke-width: 2;
  }

  .ghost-center {
    fill: var(--color-sheet);
    stroke: var(--color-muted);
    stroke-width: 1.5;
    stroke-dasharray: 3 2;
    opacity: 0.8;
  }

  .ghost-line {
    stroke: var(--color-muted);
    stroke-width: 1;
    stroke-dasharray: 3 3;
    opacity: 0.65;
    vector-effect: non-scaling-stroke;
  }

  .regions path {
    pointer-events: none;
  }

  .plot-caption {
    margin-top: var(--space-2xs);
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

</style>
