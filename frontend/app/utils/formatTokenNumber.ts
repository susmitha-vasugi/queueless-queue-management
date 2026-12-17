export function formatTokenNumber(value: string): string {
  const sequence = value.match(/(\d+)$/)?.[1];
  return sequence ? sequence.slice(-3).padStart(3, "0") : value;
}
