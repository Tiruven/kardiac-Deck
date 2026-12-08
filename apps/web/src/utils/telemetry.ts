import { api } from '../services/api.js';
import { usePreferencesStore } from '../store/preferences.js';

let reportingInitialized = false;

export function trackEvent(type: string, payload: Record<string, unknown> = {}): void {
  const { analyticsOptOut } = usePreferencesStore.getState();
  if (analyticsOptOut) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  void api.sendTelemetry(type, payload).catch(() => {});
}

export function initErrorReporting(): void {
  if (reportingInitialized || typeof window === 'undefined') return;
  reportingInitialized = true;

  window.addEventListener('error', (event) => {
    trackEvent('client_error', {
      message: event.message,
      filename: event.filename,
      lineno: event.lineno,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    trackEvent('client_unhandled_rejection', {
      reason: String(event.reason ?? 'unknown').slice(0, 200),
    });
  });
}
