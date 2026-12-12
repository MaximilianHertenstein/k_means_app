const CLUSTER_TOKENS = 12;

export function clusterColor(index: number): string {
  return `var(--cluster-${(index % CLUSTER_TOKENS) + 1})`;
}
