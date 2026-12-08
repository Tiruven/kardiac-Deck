export type UiSoundKind = 'card' | 'win' | 'lose' | 'signal' | 'achievement';

export function playUiSound(
  kind: UiSoundKind,
  enabled: boolean,
  volume = 0.6,
): void {
  if (!enabled || volume <= 0 || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const freqs: Record<UiSoundKind, number> = {
      card: 440,
      win: 784,
      lose: 220,
      signal: 587,
      achievement: 880,
    };
    osc.frequency.value = freqs[kind];
    gain.gain.value = Math.min(0.25, Math.max(0.01, volume * 0.12));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (kind === 'achievement' ? 0.25 : 0.1));
  } catch {
    // Ignore blocked audio contexts in headless browsers
  }
}

export function triggerHaptic(pattern: number | number[], enabled: boolean): void {
  if (!enabled || typeof navigator === 'undefined') return;
  if (typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore unsupported environments
    }
  }
}
