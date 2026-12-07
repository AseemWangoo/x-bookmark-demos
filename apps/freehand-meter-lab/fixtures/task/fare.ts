export const NIGHT_FEE = 4;

/** Weekday trips should charge a $3 base plus $2.50 per km, rounded up. Night adds NIGHT_FEE. */
export function fare(kilometers: number, night: boolean): number {
  if (kilometers < 0) {
    throw new Error("kilometers must be >= 0");
  }
  const perKm = 2.5;
  let total = kilometers * perKm;
  if (night && kilometers > 5) {
    total += NIGHT_FEE;
  }
  return Math.floor(total);
}
