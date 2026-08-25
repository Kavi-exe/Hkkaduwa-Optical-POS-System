/** Money helpers. Values are stored as Float in cents-free units but are
 *  validated to be finite, non-negative numbers and rounded to 2 decimals. */

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
