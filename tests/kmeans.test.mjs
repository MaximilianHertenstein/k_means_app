import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assignPoints, computeUpdate, formatInputNumber, formatNumber, isDistanceRounded, isRounded,
  parseNumber, randomCentersBetween,
} from '../src/lib/kmeans.ts';

test('Dezimaler Gleichstand: beide Minima markieren, nur das erste wählen', () => {
  for (const offset of [0, 10, 1000]) {
    const result = assignPoints([[offset + 0.2]], [[offset + 0.1], [offset + 0.3]]);
    assert.equal(result.hasTie, true);
    assert.deepEqual(result.assignments, [0]);
    assert.deepEqual(result.rows[0].cells.map(c => [c.isMinimum, c.isChosen]), [[true, true], [true, false]]);
  }
});

test('Kleine Abstände und Verschiebungen sind kein Gleichstand und keine Konvergenz', () => {
  const points = [[0], [1e-10], [3e-10]];
  const centers = [[0], [3e-10]];
  const result = assignPoints(points, centers);
  assert.equal(result.hasTie, false);
  assert.deepEqual(result.assignments, [0, 0, 1]);
  const update = computeUpdate(points, centers, result.assignments);
  assert.equal(update.converged, false);
  assert.deepEqual(update.newCenters, [[5e-11], [3e-10]]);
  assert.equal(computeUpdate(points, update.newCenters, result.assignments).converged, true);
});

test('Nur echte Anzeigerundung führt bei quadrierten Abständen zu ≈', () => {
  const result = assignPoints([[7.4], [7.1234]], [[7]]);
  const [exact, rounded] = result.rows.map(row => row.cells[0]);
  assert.equal(formatNumber(exact.value), '0,16');
  assert.equal(isDistanceRounded(exact.value, exact.terms), false);
  assert.equal(isDistanceRounded(rounded.value, rounded.terms), true);
});

test('Mehrdimensionale Zuordnung und Mittelwerte bei einem leeren Cluster', () => {
  const points = [[0, 0], [100, 1], [48, 1], [52, 0]];
  const centers = [[0, 0], [100, 1], [0, 0]];
  const { assignments } = assignPoints(points, centers);
  assert.deepEqual(assignments, [0, 1, 0, 1]);
  const update = computeUpdate(points, centers, assignments);
  assert.deepEqual(update.newCenters, [[24, 0.5], [76, 0.5], [0, 0]]);
  assert.equal(update.calculations[2].empty, true);
});

test('Zufällige Mittelpunkte bleiben auch bei schmalen und konstanten Achsen im Bereich', () => {
  const points = [[0.0001, -3.12345], [0.0002, -3.12345]];
  for (const r of [0, 0.5, 0.99999]) {
    const [[x, y]] = randomCentersBetween(points, 1, () => r);
    assert.ok(x >= 0.0001 && x <= 0.0002);
    assert.equal(y, -3.12345);
  }
});

test('Eingaben behalten ihre Genauigkeit; nur die Anzeige rundet', () => {
  for (const n of [-0.0001, 1.23456789, 1e-20, 7 / 3]) {
    assert.equal(parseNumber(formatInputNumber(n)), n);
    assert.notEqual(formatNumber(n), '0');
  }
  assert.equal(isRounded(7 / 3), true);
  assert.equal(isRounded(0.1 + 0.2), false);
  assert.equal(parseNumber(' −2,4 '), -2.4);
  for (const invalid of ['', '1 2', '1,2,3', '1e300', '1e-400']) assert.equal(parseNumber(invalid), null);
});
