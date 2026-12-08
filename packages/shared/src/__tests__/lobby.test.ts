import { describe, expect, it } from 'vitest';
import {
  censorText,
  enforceRankedLobbySettings,
  generateRoomCode,
  isValidRoomCode,
  lobbySettingsSchema,
  validateDisplayName,
} from '../index.js';

describe('room codes', () => {
  it('generates and validates 6-character unambiguous room codes', () => {
    let i = 0;
    const code = generateRoomCode((max) => (i++) % max);
    expect(code).toHaveLength(6);
    expect(isValidRoomCode(code)).toBe(true);
    expect(isValidRoomCode('abc234')).toBe(true);
    expect(isValidRoomCode('TOO_LONG')).toBe(false);
    expect(isValidRoomCode('O0I1LL')).toBe(false);
  });
});

describe('profanity filter', () => {
  it('rejects empty, oversized, and profane names and censors chat text', () => {
    expect(validateDisplayName('  ')).toEqual({ valid: false, reason: 'empty' });
    expect(validateDisplayName('a'.repeat(25))).toEqual({ valid: false, reason: 'too_long' });
    expect(validateDisplayName('BadShitName')).toEqual({ valid: false, reason: 'profanity' });
    expect(validateDisplayName('IslandAce')).toEqual({ valid: true });
    expect(censorText('oh shit nice play')).toBe('oh *** nice play');
  });
});

describe('lobby settings', () => {
  it('locks hints off and default preset when ranked is enabled', () => {
    const parsed = lobbySettingsSchema.parse({
      ranked: true,
      hintsAllowed: 'full',
      preset: 'custom_rush',
    });
    const enforced = enforceRankedLobbySettings(parsed);
    expect(enforced.hintsAllowed).toBe('off');
    expect(enforced.preset).toBe('default');
  });
});
