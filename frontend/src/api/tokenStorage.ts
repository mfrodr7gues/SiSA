
import { AuthTokens } from '../types/auth';

const REFRESH_TOKEN_STORAGE_KEY = 'sisa_api_refresh_token_v1';

const LEGACY_MOCK_KEYS = [
  'sisa_ifce_native_users_v2',
  'sisa_ifce_native_session_v3',
  'sisa_ifce_explicit_logout_v3',
  'sisa_ifce_native_events_v3',
  'sisa_ifce_native_certificates_v3',
];

const LEGACY_SESSION_KEYS = ['sisa_api_refresh_token'];

let memoryAccessToken: string | null = null;
let memoryRefreshToken: string | null = null;
let unauthorizedListeners: Array<() => void> = [];

export function cleanupLegacyMockStorage(): void {
  try {
    for (const key of LEGACY_MOCK_KEYS) {
      window.localStorage.removeItem(key);
    }

    for (const key of LEGACY_SESSION_KEYS) {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access restriction
  }
}

export function getAccessToken(): string | null {
  return memoryAccessToken;
}

export function getRefreshToken(): string | null {
  if (memoryRefreshToken) {
    return memoryRefreshToken;
  }

  try {
    const storedToken = window.sessionStorage.getItem(
      REFRESH_TOKEN_STORAGE_KEY
    );

    if (storedToken) {
      memoryRefreshToken = storedToken;
    }
  } catch {
    // Ignore storage access restriction
  }

  return memoryRefreshToken;
}

export function setAuthTokens(tokens: Partial<AuthTokens>): void {
  if (typeof tokens.access === 'string' && tokens.access.length > 0) {
    memoryAccessToken = tokens.access;
  }

  if (typeof tokens.refresh === 'string' && tokens.refresh.length > 0) {
    memoryRefreshToken = tokens.refresh;

    try {
      window.sessionStorage.setItem(
        REFRESH_TOKEN_STORAGE_KEY,
        tokens.refresh
      );
    } catch {
      // Ignore storage access restriction
    }
  }
}

export function clearAuthTokens(): void {
  memoryAccessToken = null;
  memoryRefreshToken = null;

  try {
    window.sessionStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage access restriction
  }
}

export function subscribeUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.push(listener);

  return () => {
    unauthorizedListeners = unauthorizedListeners.filter(
      (l) => l !== listener
    );
  };
}

export function notifyUnauthorized(): void {
  for (const listener of unauthorizedListeners) {
    listener();
  }
}
