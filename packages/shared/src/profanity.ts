const BLOCKED_TERMS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'cunt',
  'dick',
  'slut',
  'whore',
  'nigger',
  'faggot',
];

function buildTermRegex(term: string): RegExp {
  return new RegExp(`\\b${term}\\b`, 'gi');
}

export function containsProfanity(input: string): boolean {
  const normalized = input.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  for (const term of BLOCKED_TERMS) {
    if (buildTermRegex(term).test(normalized) || normalized.includes(term)) {
      return true;
    }
  }
  return false;
}

export interface DisplayNameValidation {
  readonly valid: boolean;
  readonly reason?: 'empty' | 'too_long' | 'profanity';
}

export function validateDisplayName(name: string): DisplayNameValidation {
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    return { valid: false, reason: 'empty' };
  }
  if (trimmed.length > 24) {
    return { valid: false, reason: 'too_long' };
  }
  if (containsProfanity(trimmed)) {
    return { valid: false, reason: 'profanity' };
  }
  return { valid: true };
}

export function censorText(text: string): string {
  let result = text;
  for (const term of BLOCKED_TERMS) {
    result = result.replace(buildTermRegex(term), '***');
  }
  return result;
}
