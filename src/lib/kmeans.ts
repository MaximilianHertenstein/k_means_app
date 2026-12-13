export type Point = number[];

export const EPSILON = 1e-9;
export const MAX_ITERATIONS = 100;

export interface DistanceTerm {
  a: number;
  b: number;
  diff: number;
  squared: number;
}

export interface DistanceCell {
  centerIndex: number;
  terms: DistanceTerm[];
  value: number;
  isMinimum: boolean;
  isChosen: boolean;
}

export interface AssignmentRow {
  pointIndex: number;
  cells: DistanceCell[];
  chosenCenter: number;
}

export interface AssignmentResult {
  iteration: number;
  centers: Point[];
  rows: AssignmentRow[];
  assignments: number[];
  hasTie: boolean;
}

export interface MeanCalculation {
  clusterIndex: number;
  memberIndices: number[];
  count: number;
  sums: number[];
  means: Point;
  empty: boolean;
  unchanged: boolean;
}

export interface UpdateResult {
  centersBefore: Point[];
  newCenters: Point[];
  calculations: MeanCalculation[];
  converged: boolean;
}

export interface IterationRecord {
  number: number;
  centersBefore: Point[];
  assignment: AssignmentResult;
  update: UpdateResult;
  movedCount: number | null;
}

export interface InitInfo {
  method: 'first' | 'random' | 'between' | 'manual';
  indices: number[] | null;
  centers: Point[];
}

export function clonePoint(point: Point): Point {
  return [...point];
}

export function cloneCenters(centers: Point[]): Point[] {
  return centers.map(clonePoint);
}

export function nearlyEqual(a: number, b: number): boolean {
  return Math.abs(a - b) <= EPSILON;
}

export function samePoint(a: Point, b: Point): boolean {
  return a.length === b.length && a.every((value, index) => nearlyEqual(value, b[index]));
}

export function sameCenters(a: Point[], b: Point[]): boolean {
  return a.length === b.length && a.every((center, index) => samePoint(center, b[index]));
}

export function squaredDistanceTerms(point: Point, center: Point): DistanceTerm[] {
  return point.map((value, dimension) => {
    const diff = value - center[dimension];
    return {
      a: value,
      b: center[dimension],
      diff,
      squared: diff * diff,
    };
  });
}

export function squaredDistance(point: Point, center: Point): number {
  return squaredDistanceTerms(point, center).reduce((sum, term) => sum + term.squared, 0);
}

function sumTerms(terms: DistanceTerm[]): number {
  return terms.reduce((sum, term) => sum + term.squared, 0);
}

export function assignPoints(points: Point[], centers: Point[], iteration = 1): AssignmentResult {
  if (centers.length === 0) {
    throw new Error('Ohne Mittelpunkte kann keine Zuordnung berechnet werden.');
  }

  let hasTie = false;

  const rows: AssignmentRow[] = points.map((point, pointIndex) => {
    const cells: DistanceCell[] = centers.map((center, centerIndex) => {
      const terms = squaredDistanceTerms(point, center);
      return {
        centerIndex,
        terms,
        value: sumTerms(terms),
        isMinimum: false,
        isChosen: false,
      };
    });

    const minimum = Math.min(...cells.map((cell) => cell.value));
    const minima = cells.filter((cell) => cell.value === minimum);
    const chosen = cells.find((cell) => cell.value === minimum)!.centerIndex;

    if (minima.length > 1) hasTie = true;

    for (const cell of cells) {
      cell.isMinimum = cell.value === minimum;
      cell.isChosen = cell.centerIndex === chosen;
    }

    return { pointIndex, cells, chosenCenter: chosen };
  });

  return {
    iteration,
    centers: cloneCenters(centers),
    rows,
    assignments: rows.map((row) => row.chosenCenter),
    hasTie,
  };
}

export function computeUpdate(
  points: Point[],
  centers: Point[],
  assignments: number[],
): UpdateResult {
  const calculations: MeanCalculation[] = centers.map((center, clusterIndex) => {
    const memberIndices = assignments
      .map((assigned, pointIndex) => (assigned === clusterIndex ? pointIndex : -1))
      .filter((index) => index >= 0);
    const count = memberIndices.length;
    const dimension = center.length;

    if (count === 0) {
      return {
        clusterIndex,
        memberIndices,
        count,
        sums: Array.from({ length: dimension }, () => 0),
        means: clonePoint(center),
        empty: true,
        unchanged: true,
      };
    }

    const sums = Array.from({ length: dimension }, (_, dimensionIndex) =>
      memberIndices.reduce((sum, pointIndex) => sum + points[pointIndex][dimensionIndex], 0),
    );
    const means = sums.map((sum) => sum / count);

    return {
      clusterIndex,
      memberIndices,
      count,
      sums,
      means,
      empty: false,
      unchanged: samePoint(means, center),
    };
  });

  const newCenters = calculations.map((calculation) => calculation.means);

  return {
    centersBefore: cloneCenters(centers),
    newCenters,
    calculations,
    converged: calculations.every((calculation) => calculation.unchanged),
  };
}

export function countChangedAssignments(previous: number[] | null, next: number[]): number | null {
  if (!previous || previous.length !== next.length) return null;
  return next.reduce((count, assigned, index) => count + (assigned !== previous[index] ? 1 : 0), 0);
}

export function clusterMembers(assignments: number[] | null, clusterCount: number): number[][] {
  const members = Array.from({ length: clusterCount }, () => [] as number[]);
  if (!assignments) return members;
  assignments.forEach((assigned, pointIndex) => {
    if (members[assigned]) members[assigned].push(pointIndex);
  });
  return members;
}

const SUBSCRIPT_DIGITS = ['₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];

export function axisLabel(dimension: number): string {
  return `x${SUBSCRIPT_DIGITS[dimension] ?? String(dimension + 1)}`;
}

const numberFormatter = new Intl.NumberFormat('de-DE', {
  maximumFractionDigits: 3,
  minimumFractionDigits: 0,
  useGrouping: false,
});

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '–';
  const normalized = Math.abs(value) < 1e-12 ? 0 : value;
  return numberFormatter.format(normalized);
}

export function formatInputNumber(value: number): string {
  return formatNumber(value);
}

export function formatCoord(point: Point): string {
  return `(${point.map((value) => formatNumber(value)).join(' | ')})`;
}

export function parseNumber(raw: string): number | null {
  const normalized = raw
    .trim()
    .replace(/\s+/g, '')
    .replace(/−/g, '-')
    .replace(',', '.');
  if (!normalized) return null;
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

export function sampleIndices(
  count: number,
  upperBound: number,
  random: () => number = Math.random,
): number[] {
  const indices = Array.from({ length: upperBound }, (_, index) => index);
  for (let index = indices.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [indices[index], indices[swapIndex]] = [indices[swapIndex], indices[index]];
  }
  return indices.slice(0, count).sort((a, b) => a - b);
}

export function randomCentersBetween(
  points: Point[],
  count: number,
  random: () => number = Math.random,
): Point[] {
  const dimension = points[0]?.length ?? 0;
  const minima = Array.from({ length: dimension }, (_, dimensionIndex) =>
    Math.min(...points.map((point) => point[dimensionIndex])),
  );
  const maxima = Array.from({ length: dimension }, (_, dimensionIndex) =>
    Math.max(...points.map((point) => point[dimensionIndex])),
  );

  return Array.from({ length: count }, () =>
    minima.map((minimum, dimensionIndex) => {
      const span = maxima[dimensionIndex] - minimum;
      return Math.round((minimum + random() * span) * 1000) / 1000;
    }),
  );
}
