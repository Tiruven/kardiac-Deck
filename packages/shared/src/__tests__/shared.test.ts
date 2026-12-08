import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  deckSpecSchema,
  getFieldMeta,
  getSchemaMeta,
  unwrapZodSchema,
  withFieldMeta,
  withSchemaMeta,
} from '../index.js';

describe('deckSpecSchema', () => {
  it('accepts valid 1 to 8 decks with optional jokers', () => {
    expect(deckSpecSchema.parse({ decks: 1 })).toEqual({ decks: 1 });
    expect(deckSpecSchema.parse({ decks: 8, jokersPerDeck: 2 })).toEqual({
      decks: 8,
      jokersPerDeck: 2,
    });
  });

  it('rejects out-of-range deck counts', () => {
    expect(() => deckSpecSchema.parse({ decks: 0 })).toThrow();
    expect(() => deckSpecSchema.parse({ decks: 9 })).toThrow();
    expect(() => deckSpecSchema.parse({ decks: 1.5 })).toThrow();
  });
});

describe('zod metadata helpers', () => {
  it('unwraps ZodDefault and ZodOptional to locate field metadata', () => {
    const field = withFieldMeta(z.number().int().min(1).max(8), {
      labelKey: 'test.decks',
      step: 1,
    })
      .default(2)
      .optional();

    const meta = getFieldMeta(field);
    expect(meta?.labelKey).toBe('test.decks');
    expect(meta?.step).toBe(1);

    const unwrapped = unwrapZodSchema(field);
    expect(unwrapped.isOptional).toBe(true);
    expect(unwrapped.hasDefault).toBe(true);
    expect(unwrapped.defaultValue).toBe(2);
  });

  it('stores and retrieves schema presets metadata', () => {
    const schema = withSchemaMeta(
      z.object({
        decks: z.number().default(1),
      }),
      {
        presets: [{ id: 'fast', labelKey: 'presets.fast', values: { decks: 2 } }],
      },
    );

    const meta = getSchemaMeta(schema);
    expect(meta?.presets).toHaveLength(1);
    expect(meta?.presets?.[0]?.id).toBe('fast');
  });
});
