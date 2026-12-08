import { describe, expect, it } from 'vitest';
import en from '../locales/en.json';
import fr from '../locales/fr.json';
import mfe from '../locales/mfe.json';
import reviewFlags from '../locales/mfe-review-flags.json';

function collectLeafKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') {
      keys.push(p);
    } else if (v && typeof v === 'object') {
      keys.push(...collectLeafKeys(v as Record<string, unknown>, p));
    }
  }
  return keys.sort();
}

describe('Phase 9 i18n Parity & Kreol Review Flags', () => {
  it('maintains 100% key parity across en.json, fr.json, and mfe.json', () => {
    const enKeys = collectLeafKeys(en);
    const frKeys = collectLeafKeys(fr);
    const mfeKeys = collectLeafKeys(mfe);

    expect(frKeys).toEqual(enKeys);
    expect(mfeKeys).toEqual(enKeys);
    expect(reviewFlags.flaggedKeys.sort()).toEqual(enKeys);
  });
});
