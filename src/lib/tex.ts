import { formatNumber } from './kmeans';

export function texNumber(value: number): string {
  return formatNumber(value).replace(/,/g, '{,}');
}

export const meanFormulaTex =
  'c = \\frac{1}{|S|} \\sum_{p \\in S} p = \\frac{p_1 + p_2 + \\cdots + p_{|S|}}{|S|}';

export function distanceFormulaTex(dimension: number): string {
  const size = Math.max(1, dimension);
  if (size === 1) return 'd^2(p,c) = (p - c)^2';

  const visible = Math.min(size, 3);
  const terms = Array.from(
    { length: visible },
    (_, index) => `(p_{${index + 1}} - c_{${index + 1}})^2`,
  );

  if (size > visible) {
    terms.push(`\\cdots`, `(p_{${size}} - c_{${size}})^2`);
  }

  return `d^2(p,c) = ${terms.join(' + ')}`;
}

export function meanEquationTex(
  label: string,
  values: number[],
  count: number,
  result: number,
): string {
  return `${label} = \\frac{${values.map(texNumber).join(' + ')}}{${count}} = ${texNumber(result)}`;
}
