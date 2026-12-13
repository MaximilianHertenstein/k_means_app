import { formatNumber, isRounded } from './kmeans';

export function texNumber(value: number): string {
  return formatNumber(value).replace(',', '{,}').replace(/e\+?(-?\d+)/, '\\cdot 10^{$1}');
}

export const meanFormulaTex =
  'c = \\frac{1}{|S|} \\sum_{p \\in S} p = \\frac{p_1 + p_2 + \\cdots + p_{|S|}}{|S|}';

export function distanceFormulaTex(dimension: number): string {
  const size = Math.max(1, dimension);
  if (size === 1) return 'd^2(p,c) = (p - c)^2';

  const terms = Array.from(
    { length: size },
    (_, index) => `(p_{${index + 1}} - c_{${index + 1}})^2`,
  );

  return `d^2(p,c) = ${terms.join(' + ')}`;
}

export function meanEquationTex(
  label: string,
  values: number[],
  count: number,
  result: number,
): string {
  const sum = values.map((value, i) => i && value < 0 ? `(${texNumber(value)})` : texNumber(value));
  const rounded = values.some(isRounded);
  return `${label} ${rounded ? '\\approx' : '='} \\frac{${sum.join(' + ')}}{${count}} ${rounded || isRounded(result) ? '\\approx' : '='} ${texNumber(result)}`;
}
