/** Score levels are indexed from 0. The desk shows a 1–5 urgency. */
export function urgencyOnScale(score: number): number {
  return score + 1;
}
