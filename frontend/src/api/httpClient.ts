import { buildApiUrl } from './config';
import {
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  notifyUnauthorized,
  setAuthTokens,
} from './tokenStorage';

export class ApiError extends Error {
  readonly status: number;
  readonly data: unknown;
  readonly fieldErrors: Record<string, string>;

  constructor(
    message: string,
    status: number,
    data?: unknown,
    fieldErrors: Record<string, string> = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.fieldErrors = fieldErrors;
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: Record<string, string | number | boolean | null | undefined>;
  body?: unknown;
  headers?: Record<string, string>;
  auth?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
  skipAuthRefresh?: boolean;
}

const DEFAULT_TIMEOUT_MS = 20000;
let activeRefreshPromise: Promise<string | null> | null = null;

function extractFieldErrors(data: unknown): Record<string, string> {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return {};
  }
  const record = data as Record<string, unknown>;
  const result: Record<string, string> = {};

  for (const [key, val] of Object.entries(record)) {
    if (key === 'detail' || key === 'message' || key === 'error') continue;
    if (typeof val === 'string' && val.trim()) {
      result[key] = val.trim();
    } else if (Array.isArray(val) && val.length > 0) {
      const firstStr = val.find((item) => typeof item === 'string');
      if (typeof firstStr === 'string' && firstStr.trim()) {
        result[key] = firstStr.trim();
      }
    }
  }
  return result;
}

export function extractApiErrorMessage(
  data: unknown,
  status: number,
  fallbackText?: string
): string {
  if (typeof data === 'string' && data.trim() && !data.trim().startsWith('<')) {
    return data.trim();
  }
  if (Array.isArray(data)) {
    const first = data.find((x) => typeof x === 'string');
    if (typeof first === 'string' && first.trim()) return first.trim();
  }
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    if (typeof obj.detail === 'string' && obj.detail.trim()) return obj.detail.trim();
    if (typeof obj.message === 'string' && obj.message.trim()) return obj.message.trim();
    if (typeof obj.error === 'string' && obj.error.trim()) return obj.error.trim();

    if (Array.isArray(obj.non_field_errors) && obj.non_field_errors.length > 0) {
      const msg = obj.non_field_errors.find((x) => typeof x === 'string');
      if (typeof msg === 'string' && msg.trim()) return msg.trim();
    }

    const fields = extractFieldErrors(obj);
    const entries = Object.entries(fields);
    if (entries.length > 0) {
      return entries.map(([k, v]) => (k === 'non_field_errors' ? v : `${k}: ${v}`)).join(' · ');
    }
  }

  if (fallbackText && fallbackText.trim() && !fallbackText.trim().startsWith('<')) {
    return fallbackText.trim();
  }

  if (status === 400) {
    return 'Dados inválidos, operação indisponível ou regra de negócio não atendida.';
  }
  if (status === 401) return 'Sessão expirada ou não autenticada. Faça login novamente.';
  if (status === 403) return 'Você não possui permissão para realizar esta operação.';
  if (status === 404) return 'Recurso não encontrado.';
  if (status === 429) return 'Muitas solicitações. Aguarde alguns instantes antes de tentar novamente.';
  if (status === 503) return 'Serviço temporariamente indisponível. Tente novamente em instantes.';
  if (status >= 500) return 'Erro interno no servidor da API. Tente novamente mais tarde.';
  return `Erro na requisição (HTTP ${status}).`;
}

function parseErrorPayload(rawText: string): unknown {
  if (!rawText) return null;
  try {
    return JSON.parse(rawText) as unknown;
  } catch {
    return rawText;
  }
}

function createTimeoutController(
  timeoutMs: number,
  externalSignal?: AbortSignal
): { controller: AbortController; cleanup: () => void } {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => {
    controller.abort(new DOMException('Tempo limite da requisição excedido.', 'TimeoutError'));
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    controller,
    cleanup: () => {
      window.clearTimeout(timeoutId);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

export async function refreshAccessToken(): Promise<string | null> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  const refresh = getRefreshToken();
  if (!refresh) {
    return null;
  }

  activeRefreshPromise = (async () => {
    const { controller, cleanup } = createTimeoutController(DEFAULT_TIMEOUT_MS);
    try {
      const response = await fetch(buildApiUrl('/contas/atualizar-token/'), {
        method: 'POST',
        headers: new Headers({
          Accept: 'application/json',
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({ refresh }),
        signal: controller.signal,
      });

      if (!response.ok) {
        clearAuthTokens();
        return null;
      }

      const data = (await response.json()) as { access?: string; refresh?: string };
      if (!data.access) {
        clearAuthTokens();
        return null;
      }

      setAuthTokens({ access: data.access, refresh: data.refresh ?? refresh });
      return data.access;
    } catch {
      return null;
    } finally {
      cleanup();
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

async function performFetch(
  path: string,
  options: RequestOptions = {},
  overrideToken?: string | null
): Promise<Response> {
  const method = options.method ?? 'GET';
  const authEnabled = options.auth !== false;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const headers = new Headers(options.headers);

  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  let bodyInit: BodyInit | undefined;
  if (options.body instanceof FormData) {
    bodyInit = options.body;
  } else if (options.body instanceof URLSearchParams) {
    bodyInit = options.body;
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/x-www-form-urlencoded');
    }
  } else if (options.body !== undefined) {
    bodyInit = JSON.stringify(options.body);
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
  }

  if (authEnabled) {
    const token = overrideToken ?? getAccessToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const { controller, cleanup } = createTimeoutController(timeoutMs, options.signal);

  try {
    const response = await fetch(buildApiUrl(path, options.query), {
      method,
      headers,
      body: bodyInit,
      signal: controller.signal,
    });
    return response;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (options.signal?.aborted) {
        throw err;
      }
      throw new ApiError('Tempo limite de conexão com o servidor excedido.', 408);
    }
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      throw new ApiError('Tempo limite de conexão com o servidor excedido.', 408);
    }
    throw new ApiError(
      'Não foi possível conectar ao servidor da API do SiSA. Verifique se o backend está em execução.',
      0
    );
  } finally {
    cleanup();
  }
}

export async function apiRequest<T = unknown>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const authEnabled = options.auth !== false;
  let response = await performFetch(path, options);

  if (
    response.status === 401 &&
    authEnabled &&
    !options.skipAuthRefresh &&
    getRefreshToken()
  ) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      response = await performFetch(path, options, newAccess);
    } else {
      clearAuthTokens();
      notifyUnauthorized();
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') || '';

  if (!response.ok) {
    const rawText = await response.text().catch(() => '');
    const parsedData = parseErrorPayload(rawText);
    const fieldErrors = extractFieldErrors(parsedData);
    const message = extractApiErrorMessage(parsedData, response.status, rawText);

    if (response.status === 401 && authEnabled && !options.skipAuthRefresh) {
      clearAuthTokens();
      notifyUnauthorized();
    }

    throw new ApiError(message, response.status, parsedData, fieldErrors);
  }

  if (contentType.includes('application/json')) {
    return (await response.json()) as T;
  }

  const text = await response.text();
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as unknown as T;
  }
}

function parseFilenameFromDisposition(
  headerValue: string | null,
  fallbackFilename: string
): string {
  if (!headerValue) return fallbackFilename;
  const utfMatch = headerValue.match(/filename\*=UTF-8''([^;]+)/i);
  if (utfMatch && utfMatch[1]) {
    try {
      return decodeURIComponent(utfMatch[1].trim().replace(/^["']|["']$/g, ''));
    } catch {
      // Fallback to standard filename parsing
    }
  }
  const simpleMatch = headerValue.match(/filename="?([^";]+)"?/i);
  if (simpleMatch && simpleMatch[1]) {
    return simpleMatch[1].trim();
  }
  return fallbackFilename;
}

export async function apiDownloadBlob(
  path: string,
  options: Omit<RequestOptions, 'headers'> & { accept?: string; fallbackFilename: string }
): Promise<{ blob: Blob; filename: string }> {
  const authEnabled = options.auth !== false;
  const headers = {
    Accept: options.accept ?? 'application/pdf, application/octet-stream',
  };

  let response = await performFetch(path, { ...options, headers });

  if (
    response.status === 401 &&
    authEnabled &&
    !options.skipAuthRefresh &&
    getRefreshToken()
  ) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      response = await performFetch(path, { ...options, headers }, newAccess);
    } else {
      clearAuthTokens();
      notifyUnauthorized();
    }
  }

  if (!response.ok) {
    const rawText = await response.text().catch(() => '');
    const parsedData = parseErrorPayload(rawText);
    const message = extractApiErrorMessage(parsedData, response.status, rawText);
    throw new ApiError(message, response.status, parsedData);
  }

  const blob = await response.blob();
  const filename = parseFilenameFromDisposition(
    response.headers.get('content-disposition'),
    options.fallbackFilename
  );
  return { blob, filename };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}
