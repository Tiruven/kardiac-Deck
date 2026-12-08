import type { Rng } from '@card-game/shared';

function cyrb128(str: string): [number, number, number, number] {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < str.length; i += 1) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

function sfc32(aInit: number, bInit: number, cInit: number, dInit: number): () => number {
  let a = aInit >>> 0;
  let b = bInit >>> 0;
  let c = cInit >>> 0;
  let d = dInit >>> 0;
  return () => {
    a |= 0;
    b |= 0;
    c |= 0;
    d |= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
}

export function createRng(seed: string | number): Rng {
  const seedStr = String(seed);
  const [a, b, c, d] = cyrb128(seedStr);
  const nextRaw = sfc32(a, b, c, d);

  const rng: Rng = {
    seed: seedStr,
    next(): number {
      return nextRaw();
    },
    nextInt(maxExclusive: number): number {
      if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
        throw new RangeError(`nextInt requires a positive integer, received ${maxExclusive}`);
      }
      return Math.floor(nextRaw() * maxExclusive);
    },
    shuffle<T>(items: readonly T[]): T[] {
      const copy = items.slice();
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(nextRaw() * (i + 1));
        const temp = copy[i]!;
        copy[i] = copy[j]!;
        copy[j] = temp;
      }
      return copy;
    },
    fork(label: string): Rng {
      return createRng(`${seedStr}:${label}`);
    },
  };

  return rng;
}

export function deriveRoundSeed(matchSeed: string, round: number): string {
  return `${matchSeed}:round-${round}`;
}

export function createRoundRng(matchSeed: string, round: number): Rng {
  return createRng(deriveRoundSeed(matchSeed, round));
}
