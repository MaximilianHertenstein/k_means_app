<script lang="ts">
  import type { Point } from './kmeans';
  import { axisLabel, formatCoord, formatNumber, samePoint } from './kmeans';
  import { clusterColor } from './palette';

  interface Props {
    dimension: number;
    points: Point[];
    centers: Point[];
    regionCenters?: Point[] | null;
    assignments?: number[] | null;
    editable?: boolean;
    showRegions?: boolean;
    showValues: boolean;
    focusedPoint: number | null;
    condensed: boolean;
    ghostCenters?: Point[] | null;
    ghostLabel?: string;
    showConnections?: boolean;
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
    showValues,
    focusedPoint,
    condensed,
    ghostCenters = null,
    ghostLabel = 'alt',
    showConnections = false,
    onCenterMove,
  }: Props = $props();

  let svgElement = $state<SVGSVGElement | null>(null);
  let frameWidth = $state(0);
  let frameHeight = $state(0);
  let dragging = $state<number | null>(null);
  let frozenDomain = $state.raw<{ xAxis: Axis; yAxis: Axis } | null>(null);
  let nudgeAnnouncement = $state('');

  const isTwoDimensional = $derived(dimension === 2);
  const WIDTH = $derived(frameWidth || 820);
  const compact = $derived(WIDTH < 520);
  const height = $derived(frameHeight || 360);
  const margin = $derived(
    isTwoDimensional
      ? {
          left: compact ? 42 : 62,
          right: compact ? 18 : 28,
          top: compact ? 24 : 28,
          bottom: compact ? 46 : 54,
        }
      : { left: compact ? 20 : 42, right: compact ? 32 : 54, top: 12, bottom: 12 },
  );
  const plotWidth = $derived(WIDTH - margin.left - margin.right);
  const plotHeight = $derived(height - margin.top - margin.bottom);
  const tickTarget = $derived(Math.min(16, Math.max(4, Math.floor(plotWidth / 60))));
  const axisY1D = $derived(centers.length ? height - 108 : height * 0.68);
  const centerY1D = $derived(height - 47);
  const valuesVisible = $derived(showValues && !isTwoDimensional && points.length <= 18);

  type Axis = { min: number; max: number; ticks: number[] };

  function niceStep(roughStep: number) {
    const magnitude = 10 ** Math.floor(Math.log10(roughStep));
    const normalized = roughStep / magnitude;
    let step: number;
    if (normalized < 1.5) step = 1;
    else if (normalized < 2.25) step = 2;
    else if (normalized < 3) step = 2.5;
    else if (normalized < 7.5) step = 5;
    else step = 10;
    return step * magnitude;
  }

  function axis(min: number, max: number, step: number): Axis {
    const start = Math.ceil(min / step - 1e-9);
    const end = Math.floor(max / step + 1e-9);
    const ticks: number[] = [];
    for (let i = start; i <= end; i++) {
      ticks.push(i * step);
    }
    return { min, max, ticks };
  }

  const geometry = $derived.by(() => {
    if (frozenDomain) return frozenDomain;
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

    const left = Math.min(...allX);
    const right = Math.max(...allX);
    if (!isTwoDimensional) {
      const padding = right - left <= Math.abs(right) * 1e-12
        ? Math.abs(right) * 0.56 || 1.12
        : (right - left) * 0.06;
      const step = niceStep((right - left + 2 * padding) / tickTarget);
      return {
        xAxis: axis(Math.floor((left - padding) / step) * step, Math.ceil((right + padding) / step) * step, step),
        yAxis: { min: 0, max: 1, ticks: [] },
      };
    }

    // Both axes must use the same units per pixel for visual distances to be comparable.
    const bottom = Math.min(...allY);
    const top = Math.max(...allY);
    const span = Math.max(right - left, top - bottom);
    const magnitude = Math.max(Math.abs(left), Math.abs(right), Math.abs(bottom), Math.abs(top));
    const units = span <= magnitude * 1e-12
      ? (magnitude || 2) / Math.min(plotWidth, plotHeight)
      : Math.max((right - left) / Math.max(1, plotWidth - 64), (top - bottom) / Math.max(1, plotHeight - 64));
    const step = niceStep(units * 40);
    const x = (left + right) / 2;
    const y = (bottom + top) / 2;
    return {
      xAxis: axis(x - units * plotWidth / 2, x + units * plotWidth / 2, step),
      yAxis: axis(y - units * plotHeight / 2, y + units * plotHeight / 2, step),
    };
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

  const rowGap = $derived(valuesVisible ? 62 : 40);
  const pointRows = $derived.by(() => {
    if (isTwoDimensional) return { rows: [], count: 0 };
    const sorted = points
      .map((point, index) => ({ value: point[0], index }))
      .sort((a, b) => a.value - b.value);
    const maxRows = points.length <= 18 ? points.length : 3;
    const rightEdges: number[] = [];
    const rows = Array.from({ length: points.length }, () => 0);

    for (const item of sorted) {
      const pixelX = scaleX(item.value);
      const halfWidth = valuesVisible ? Math.max(compact ? 17 : 20, formatNumber(item.value).length * 5) : 17;
      let row = 0;
      while (row < maxRows - 1 && pixelX - halfWidth < rightEdges[row]) row += 1;
      rows[item.index] = row;
      rightEdges[row] = pixelX + halfWidth;
    }
    return { rows, count: rightEdges.length };
  });

  // Keep the highest label above its dot and below the region names, even on narrow screens.
  const rowSpan = $derived((pointRows.count - 1) * rowGap);
  const minHeight = $derived(isTwoDimensional ? 0 : centers.length
    ? 108 + rowSpan + (valuesVisible ? 112 : 90)
    : (rowSpan + (valuesVisible ? 86 : 64)) / 0.68);

  const pointPositions = $derived.by(() => {
    if (isTwoDimensional) {
      return points.map((point) => ({ x: scaleX(point[0]), y: scaleY(point[1]) }));
    }

    const offset = Math.max(24, (axisY1D - rowSpan - (centers.length ? 62 : 24)) / 2);
    return points.map((point, index) => ({
      x: scaleX(point[0]),
      y: axisY1D - offset - rowGap * pointRows.rows[index],
    }));
  });

  const centerPositions = $derived(
    centers.map((center) => ({
      x: scaleX(center[0]),
      y: isTwoDimensional ? scaleY(center[1]) : centerY1D,
    })),
  );

  const regionSource = $derived(regionCenters && regionCenters.length > 0 ? regionCenters : centers);

  const ghostPositions = $derived(
    (ghostCenters ?? []).map((center) => ({
      x: scaleX(center[0]),
      y: isTwoDimensional ? scaleY(center[1]) : centerY1D,
    })),
  );

  // Place the labels beside crowded points without moving the data markers.
  const planeLabels = $derived.by(() => {
    if (!isTwoDimensional) return [];
    const markers = [...pointPositions, ...centerPositions, ...ghostPositions];
    const labels: (Vec | undefined)[] = [];
    const offsets = [[0, -22], [28, 0], [-28, 0], [0, 22], [22, -20], [-22, -20], [22, 20], [-22, 20]];
    for (const [index, marker] of [...pointPositions, ...centerPositions].entries()) {
      if (index < points.length && points.length > 18 && index !== focusedPoint) {
        labels.push(undefined);
        continue;
      }
      const candidates = offsets.map(([dx, dy]) => ({ x: marker.x + dx, y: marker.y + dy }));
      labels.push(candidates.find(({ x, y }) =>
        x > margin.left + 15 && x < WIDTH - 16 && y > 12 && y < height - margin.bottom - 8 &&
        !markers.some((p) => Math.abs(x - p.x) < 24 && Math.abs(y - p.y) < 19) &&
        !labels.some((p) => p && Math.abs(x - p.x) < 34 && Math.abs(y - p.y) < 21)));
    }
    return labels;
  });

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
    const midpointX = (center.x + other.x) / 2;
    const midpointY = (center.y + other.y) / 2;
    const inside = (point: Vec) =>
      (point.x - midpointX) * dx + (point.y - midpointY) * dy <= 0;
    const result: Vec[] = [];

    for (let index = 0; index < polygon.length; index += 1) {
      const current = polygon[index];
      const previous = polygon[(index + polygon.length - 1) % polygon.length];
      const currentInside = inside(current);
      const previousInside = inside(previous);

      if (currentInside !== previousInside) {
        const denom =
          (previous.x - current.x) * dx + (previous.y - current.y) * dy;
        if (denom !== 0) {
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
    if (!showRegions || regionSource.length === 0) return [];
    // Coincident centers always lose to the first one, just as in assignPoints.
    const seen = new Set<string>();
    const unique = regionSource.flatMap(([x, y], index) => {
      const key = `${x},${y}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ x, y, index }];
    });

    if (!isTwoDimensional) {
      const ordered = unique
        .map(({ x, index }) => ({ x: scaleX(x), index }))
        .sort((a, b) => a.x - b.x);
      return ordered.map((entry, orderedIndex) => {
        const previous = ordered[orderedIndex - 1];
        const next = ordered[orderedIndex + 1];
        const left = previous ? (entry.x + previous.x) / 2 : margin.left;
        const right = next ? (entry.x + next.x) / 2 : margin.left + plotWidth;
        return {
          index: entry.index,
          path: `M ${left} ${margin.top} L ${right} ${margin.top} L ${right} ${height - margin.bottom} L ${left} ${height - margin.bottom} Z`,
          label: right - left < 24 ? null : { x: (left + right) / 2, y: margin.top + 18 },
        };
      });
    }

    // Clip in data coordinates before projecting the polygons onto the grid.
    const { xAxis, yAxis } = geometry;
    const markers = [...pointPositions, ...centerPositions, ...planeLabels.filter((p) => p !== undefined)];
    return unique.map((center) => {
      const { index } = center;
      let polygon: Vec[] = [
        { x: xAxis.min, y: yAxis.max },
        { x: xAxis.max, y: yAxis.max },
        { x: xAxis.max, y: yAxis.min },
        { x: xAxis.min, y: yAxis.min },
      ];
      unique.forEach((other) => {
        if (other !== center) polygon = clipPolygon(polygon, center, other);
      });
      if (polygon.length < 3) return { index, path: '', label: null };
      polygon = polygon.map(({ x, y }) => ({ x: scaleX(x), y: scaleY(y) }));
      const centroid = polygon.reduce(
        (sum, vertex) => ({ x: sum.x + vertex.x / polygon.length, y: sum.y + vertex.y / polygon.length }),
        { x: 0, y: 0 },
      );
      // Move crowded labels toward a vertex while keeping them inside the convex region.
      const candidates = [centroid, ...polygon.map(({ x, y }) => ({
        x: (centroid.x + x) / 2, y: (centroid.y + y) / 2,
      }))];
      const label = candidates.find(({ x, y }) =>
        !markers.some((p) => Math.abs(x - p.x) < 42 && Math.abs(y - p.y) < 38));
      return {
        index,
        path: polygon
          .map((point, pointIndex) => `${pointIndex === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
          .join(' ') + ' Z',
        label,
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
    if (!editable || !svgElement || !event.isPrimary || event.button !== 0) return;
    frozenDomain = geometry;
    dragging = index;
    svgElement.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function roundOnAxis(value: number, axis: Axis) {
    const digits = Math.max(2, 3 - Math.floor(Math.log10(axis.max - axis.min)));
    return digits > 100 ? value : Number(value.toFixed(digits));
  }

  function moveDrag(event: PointerEvent) {
    if (dragging === null || !editable || !event.isPrimary) return;
    const position = pointerPosition(event);
    if (!position) return;

    const x = Math.min(
      Math.max(invertX(Math.min(Math.max(position.x, margin.left), margin.left + plotWidth)), geometry.xAxis.min),
      geometry.xAxis.max,
    );
    const point = [...centers[dragging]];
    point[0] = roundOnAxis(x, geometry.xAxis);

    if (isTwoDimensional) {
      const y = Math.min(
        Math.max(invertY(Math.min(Math.max(position.y, margin.top), margin.top + plotHeight)), geometry.yAxis.min),
        geometry.yAxis.max,
      );
      point[1] = roundOnAxis(y, geometry.yAxis);
    }

    onCenterMove?.(dragging, point);
  }

  function endDrag(event: PointerEvent) {
    if (dragging === null || !svgElement || !event.isPrimary) return;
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
    if (!isTwoDimensional && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) return;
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

    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      point[1] = roundOnAxis(point[1], geometry.yAxis);
    } else {
      point[0] = roundOnAxis(point[0], geometry.xAxis);
    }
    nudgeAnnouncement = `${centerLabel(index)}: ${formatCoord(point)}`;
    onCenterMove?.(index, point);
  }

  function centerLabel(index: number): string {
    return `C${index + 1}`;
  }
</script>

<div class="plot-frame" class:condensed class:plane={isTwoDimensional} class:with-centers={centers.length > 0}
  style:min-height={`${minHeight}px`}
  bind:clientWidth={frameWidth} bind:clientHeight={frameHeight}>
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
    <pattern id="plot-dots" width="22" height="22" patternUnits="userSpaceOnUse">
      <circle cx="11" cy="11" r="0.9" fill="var(--color-rule-2)" opacity=".55" />
    </pattern>
    <marker id="plot-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 0 L 8 4 L 0 8 z" fill="var(--color-muted)" />
    </marker>
    <clipPath id="plot-clip">
      <rect x={clipRect.x} y={clipRect.y} width={clipRect.width} height={clipRect.height} />
    </clipPath>
  </defs>
  {#if !isTwoDimensional}
    <rect width="100%" height="100%" fill="url(#plot-dots)" />
  {/if}

  <g class="regions" aria-hidden="true">
    {#each regions as region (region.index)}
      {#if region.path}
        <path d={region.path} fill={clusterColor(region.index)} fill-opacity="0.12" />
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
        x={margin.left}
        y={margin.top - 10}
        class="axis-title"
        text-anchor="middle"
      >
        {axisLabel(1)}
      </text>
    </g>
  {:else}
    <g class="axes" aria-hidden="true">
      <line x1={margin.left} y1={axisY1D} x2={margin.left + plotWidth + 12} y2={axisY1D} class="axis-line" marker-end="url(#plot-arrow)" />
      {#each geometry.xAxis.ticks as tick}
        <line
          x1={scaleX(tick)}
          y1={axisY1D - 5}
          x2={scaleX(tick)}
          y2={axisY1D + 6}
          class="axis-line"
        />
        <text x={scaleX(tick)} y={axisY1D + 28} class="axis-text" text-anchor="middle">
          {formatNumber(tick)}
        </text>
      {/each}
      <text x={WIDTH - (compact ? 12 : 22)} y={axisY1D + 5} class="axis-title" text-anchor="middle">
        x
      </text>
    </g>
  {/if}

  <g class="region-labels" aria-hidden="true">
    {#each regions as region (region.index)}
      {#if region.label}
        <text x={region.label.x} y={region.label.y} class="region-label" text-anchor="middle" fill={clusterColor(region.index)}>
          C{region.index + 1}
        </text>
      {/if}
    {/each}
  </g>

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
      {#if ghostCenters && !samePoint(ghostCenters[index], centers[index])}
        <circle cx={ghost.x} cy={ghost.y} r="7" class="ghost-center">
          <title>C{index + 1} {ghostLabel} {formatCoord(ghostCenters[index])}</title>
        </circle>
        <line
          x1={ghost.x}
          y1={ghost.y}
          x2={centerPositions[index]?.x ?? ghost.x}
          y2={centerPositions[index]?.y ?? ghost.y}
          class="ghost-line"
          marker-end="url(#plot-arrow)"
        />
        {#if !isTwoDimensional}
          <text x={ghost.x} y={ghost.y - 14} class="ghost-label" text-anchor="middle">
            C{index + 1} {ghostLabel}
          </text>
        {/if}
      {/if}
    {/each}
  </g>

  <g class="points">
    {#each points as point, index}
      <g class="point" class:focused={focusedPoint === index} style={`--cluster: ${assignments ? clusterColor(assignments[index]) : 'var(--color-ink)'}`}>
        {#if !isTwoDimensional}
          <line
            x1={pointPositions[index].x}
            y1={pointPositions[index].y + 6}
            x2={pointPositions[index].x}
            y2={axisY1D}
            class="point-stem"
          />
        {/if}
        {#if focusedPoint === index}
          <circle cx={pointPositions[index].x} cy={pointPositions[index].y} r="14" class="focus-ring" />
        {/if}
        <circle
          cx={pointPositions[index].x}
          cy={pointPositions[index].y}
          r={compact ? 6 : 8}
          class="point-dot"
        >
          <title>P{index + 1} {formatCoord(point)}</title>
        </circle>
        {#if isTwoDimensional && planeLabels[index]}
          <text x={planeLabels[index].x} y={planeLabels[index].y + 6} class="point-label" text-anchor="middle">
            P{index + 1}
          </text>
        {:else if !isTwoDimensional && (points.length <= 18 || focusedPoint === index)}
          <text
            x={pointPositions[index].x}
            y={pointPositions[index].y - (valuesVisible ? 38 : 16)}
            class="point-label"
            text-anchor="middle"
          >
            P{index + 1}
            {#if valuesVisible}
              <tspan x={pointPositions[index].x} dy="20" class="point-value">{formatNumber(point[0])}</tspan>
            {/if}
          </text>
        {/if}
      </g>
    {/each}
  </g>

  <g class="centers">
    {#each centers as center, index}
      {@const label = planeLabels[points.length + index]}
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
          <path d="M 0 -10 L 10 0 L 0 10 L -10 0 Z" class="center-diamond" />
          <circle r="2.2" class="center-core" />
          <title>
            {centerLabel(index)} {formatCoord(center)}{editable ? ' · im Diagramm ziehen' : ''}
          </title>
        </g>

        {#if !isTwoDimensional || label}
          <text x={label?.x ?? centerPositions[index].x} y={label ? label.y + 5 : centerY1D + 22}
            class="center-label" text-anchor="middle">
            {centerLabel(index)}
          </text>
        {/if}
      </g>
    {/each}
  </g>
</svg>
</div>

<p class="visually-hidden" role="status" aria-live="polite">{nudgeAnnouncement}</p>

{#if ghostCenters && ghostCenters.length > 0 && ghostLabel === 'Start'}
  <p class="plot-caption">Gestrichelt: Startwerte. Rauten: Endwerte.</p>
{/if}

<style>
  .plot-frame {
    width: 100%;
    min-width: 0;
    height: clamp(330px, calc(100dvh - 13rem), 48vw);
  }

  .with-centers { height: clamp(360px, 54dvh, 680px); }
  .plane { height: clamp(380px, 68dvh, 880px); }
  .condensed { height: clamp(285px, 31dvh, 420px); }
  .plane.condensed { height: clamp(370px, 48dvh, 620px); }

  @media (max-width: 59rem) {
    .plot-frame { height: clamp(325px, 48vw, 460px); }
    .with-centers:not(.plane) { height: clamp(345px, 48vw, 410px); }
  }

  .plot {
    width: 100%;
    height: 100%;
    overflow: visible;
    user-select: none;
  }

  .grid-line {
    stroke: var(--color-rule);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }

  .axis-line {
    stroke: var(--color-muted);
    stroke-width: 1.5;
    vector-effect: non-scaling-stroke;
  }

  .axis-text,
  .point-label,
  .center-label {
    font-family: var(--font-outlier);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
    fill: var(--color-muted);
  }

  .axis-title {
    font-family: var(--font-body);
    font-size: var(--text-md);
    font-style: italic;
    fill: var(--color-muted);
  }

  .axis-title:first-of-type {
    fill: var(--color-ink-2);
  }

  .point-dot {
    fill: var(--cluster);
    stroke: var(--color-sheet);
    stroke-width: 1.5;
  }

  .focus-ring {
    fill: none;
    stroke: var(--color-focus);
    stroke-width: 2;
  }

  .focused {
    --cluster: var(--color-focus) !important;
  }

  .point-stem {
    stroke: var(--cluster);
    stroke-width: 1.5;
    opacity: 0.55;
  }

  .point-label {
    fill: var(--cluster);
    paint-order: stroke;
    stroke: var(--color-sheet);
    stroke-width: 3px;
    stroke-linejoin: round;
    font-size: var(--text-md);
    font-weight: 650;
  }

  .point-value {
    font-size: var(--text-xs);
    font-weight: 500;
    fill: var(--color-muted);
  }

  @media (max-width: 48rem) {
    .axis-text, .point-label, .point-value { font-size: 14px; }
  }

  .connection-line {
    stroke-width: 1;
    opacity: 0.65;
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
    fill: var(--cluster);
    font-weight: 650;
    paint-order: stroke;
    stroke: var(--color-sheet);
    stroke-width: 3px;
    stroke-linejoin: round;
  }

  .region-label {
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: 700;
    paint-order: stroke;
    stroke: var(--color-sheet);
    stroke-width: 3px;
    stroke-linejoin: round;
  }

  .ghost-label {
    fill: var(--color-muted);
    font-family: var(--font-outlier);
    font-size: 0.875rem;
    paint-order: stroke;
    stroke: var(--color-sheet);
    stroke-width: 3px;
    stroke-linejoin: round;
  }

  .center-hit {
    fill: transparent;
    pointer-events: all;
  }

  .draggable {
    cursor: grab;
    touch-action: none;
  }

  .draggable:active .center-hit {
    cursor: grabbing;
  }

  .draggable:focus-visible {
    outline: 2px solid var(--color-focus);
    outline-offset: 2px;
  }

  .draggable:focus-visible .center-hit {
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
    padding: var(--space-2xs) var(--space-sm) var(--space-xs);
    font-size: var(--text-xs);
    color: var(--color-muted);
  }

</style>
