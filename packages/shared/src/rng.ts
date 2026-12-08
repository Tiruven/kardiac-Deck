export interface Rng {
  readonly seed: string;
  next(): number;
  nextInt(maxExclusive: number): number;
  shuffle<T>(items: readonly T[]): T[];
  fork(label: string): Rng;
}
