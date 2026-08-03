/** Money helpers. Values are stored as Float in cents-free units but are
 *  validated to be finite, non-negative numbers and rounded to 2 decimals. */

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function isInvalidMoney(value: unknown): boolean {
  return (
    typeof value !== 'number' ||
    Number.isNaN(value) ||
    !Number.isFinite(value) ||
    value < 0
  );
}

export function toMoney(value: unknown): number {
  return round2(Number(value) || 0);
}
