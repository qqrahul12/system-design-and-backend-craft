/**
 * Centralized API Client adhering to Single Responsibility Principle (SRP)
 * and Dependency Inversion Principle (DIP).
 *
 * Encapsulates base URL configuration, request serialization, error transformation,
 * HTTP headers, and enterprise-grade resilient retry mechanism with exponential
 * backoff and jitter for transient connection errors and retryable HTTP status codes.
 */

/** The only place the API origin is configured. Empty means the origin of the page, as in deploy/. */
export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080';

/** WebSockets need a full address in older browsers. */
export function openWebSocket(path: string): WebSocket {
  return new WebSocket((API_BASE || location.origin).replace(/^http/, 'ws') + path);
}

/** Opens a Server-Sent Events stream that carries the session cookie. The caller must close it. */
export function openEventStream(path: string): EventSource {
  return new EventSource(`${API_BASE}${path}`, { withCredentials: true });
}

/** Header for operations the backend deduplicates. Its presence also makes a POST safe to retry. */
export function idempotencyHeader(key: string): { 'Idempotency-Key': string } {
  return { 'Idempotency-Key': key };
}

export interface RetryConfig {
  /** Maximum number of retry attempts (default: 3) */
  retries?: number;
  /** Initial delay before first retry in milliseconds (default: 500ms) */
  baseDelayMs?: number;
  /** Maximum delay between retries in milliseconds (default: 5000ms) */
  maxDelayMs?: number;
  /** Exponential backoff factor (default: 2) */
  backoffFactor?: number;
  /** Random jitter range in milliseconds (default: 150ms) */
  jitterMs?: number;
  /** Per-attempt request timeout in milliseconds (default: 15000ms) */
  timeoutMs?: number;
  /** HTTP status codes that trigger a retry (default: [408, 429, 500, 502, 503, 504]) */
  retryableStatusCodes?: number[];
  /**
   * Custom predicate to trigger a retry for errors not retried by default.
   * It cannot enable retries for a POST or PATCH without an Idempotency-Key.
   */
  shouldRetry?: (error: unknown, attempt: number) => boolean;
}

export interface RequestOptions extends RequestInit {
  /**
   * Retry configuration for transient errors.
   * Pass `true` for default retry behavior (3 retries, exponential backoff).
   * POST and PATCH are only ever retried when they carry an Idempotency-Key header.
   * Pass `false` to disable retries.
   * Or pass custom `RetryConfig`.
   */
  retry?: boolean | RetryConfig;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly statusText: string,
    public readonly body: string,
    message?: string,
    public readonly isConnectionError: boolean = false
  ) {
    super(message || `API error ${status}: ${body || statusText}`);
    this.name = 'ApiError';
  }
}

/** Options for calls that wait on a language model, which often take longer than the default timeout. */
export const AI_REQUEST: RequestOptions = { retry: { timeoutMs: 90000 } };

/** Methods the HTTP spec defines as idempotent, so repeating one cannot duplicate its effect. */
const IDEMPOTENT_METHODS = ['GET', 'HEAD', 'OPTIONS', 'PUT', 'DELETE'];

function readErrorMessage(body: string): string | undefined {
  try {
    const parsed = JSON.parse(body) as { message?: unknown; error?: unknown };
    if (typeof parsed.message === 'string' && parsed.message) return parsed.message;
    if (typeof parsed.error === 'string' && parsed.error) return parsed.error;
  } catch {
    // Not a JSON error body
  }
  return undefined;
}

/** Text to show the user for any thrown value. */
export function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

const DEFAULT_RETRY_CONFIG: Required<Omit<RetryConfig, 'shouldRetry'>> = {
  retries: 3,
  baseDelayMs: 500,
  maxDelayMs: 5000,
  backoffFactor: 2,
  jitterMs: 150,
  timeoutMs: 15000,
  retryableStatusCodes: [408, 429, 500, 502, 503, 504],
};

function isNetworkError(error: unknown): boolean {
  if (error instanceof TypeError) {
    return true; // standard fetch throws TypeError on network/connection failures
  }
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return (
      msg.includes('failed to fetch') ||
      msg.includes('network') ||
      msg.includes('connection') ||
      msg.includes('econnrefused') ||
      msg.includes('econnreset') ||
      msg.includes('etimedout') ||
      (error.name === 'TimeoutError' || msg.includes('timeout'))
    );
  }
  return false;
}

function parseRetryAfter(response: Response): number | null {
  const header = response.headers.get('Retry-After');
  if (!header) return null;
  const seconds = Number(header);
  if (!isNaN(seconds) && seconds > 0) {
    return seconds * 1000;
  }
  const dateMs = Date.parse(header);
  if (!isNaN(dateMs)) {
    const diff = dateMs - Date.now();
    return diff > 0 ? diff : 0;
  }
  return null;
}

function calculateDelay(attempt: number, config: Required<Omit<RetryConfig, 'shouldRetry'>>, retryAfterMs: number | null): number {
  if (retryAfterMs !== null && retryAfterMs > 0) {
    return Math.min(retryAfterMs, config.maxDelayMs);
  }
  const exponential = config.baseDelayMs * Math.pow(config.backoffFactor, attempt);
  const jitter = Math.random() * config.jitterMs;
  return Math.min(exponential + jitter, config.maxDelayMs);
}

async function sleep(ms: number, signal?: AbortSignal | null): Promise<void> {
  if (signal?.aborted) {
    throw new DOMException('The operation was aborted', 'AbortError');
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    if (signal) {
      const onAbort = () => {
        clearTimeout(timer);
        signal.removeEventListener('abort', onAbort);
        reject(new DOMException('The operation was aborted', 'AbortError'));
      };
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}

function toApiError(response: Response, body: string): ApiError {
  return new ApiError(response.status, response.statusText, body, readErrorMessage(body));
}

async function request<T>(endpoint: string, options?: RequestOptions): Promise<T> {
  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE}${endpoint}`;
  const method = (options?.method ?? 'GET').toUpperCase();

  const retryEnabled = options?.retry !== false;
  const customConfig = typeof options?.retry === 'object' ? options.retry : {};
  const config = {
    ...DEFAULT_RETRY_CONFIG,
    ...customConfig,
    shouldRetry: customConfig.shouldRetry,
  };

  const isSafeToRepeat =
    IDEMPOTENT_METHODS.includes(method) || new Headers(options?.headers).has('Idempotency-Key');
  const maxRetries = retryEnabled && isSafeToRepeat ? config.retries : 0;

  let attempt = 0;
  while (true) {
    const headers = new Headers(options?.headers);

    if (options?.body && !headers.has('Content-Type') && !(options.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let attemptSignal = options?.signal;

    if (config.timeoutMs > 0) {
      const controller = new AbortController();
      timeoutId = setTimeout(() => {
        controller.abort(new DOMException(`Request timed out after ${config.timeoutMs}ms`, 'TimeoutError'));
      }, config.timeoutMs);

      if (options?.signal?.aborted) {
        controller.abort(options.signal.reason);
      } else if (options?.signal) {
        options.signal.addEventListener('abort', () => {
          clearTimeout(timeoutId);
          controller.abort(options.signal?.reason);
        }, { once: true });
      }
      attemptSignal = controller.signal;
    }

    try {
      const response = await fetch(url, {
        ...options,
        credentials: 'include',
        headers,
        signal: attemptSignal,
      });

      if (timeoutId) clearTimeout(timeoutId);

      if (!response.ok) {
        const errorBody = await response.text().catch(() => '');
        const status = response.status;
        const retryAfterMs = parseRetryAfter(response);

        const isExplicitRetry = config.shouldRetry
          ? config.shouldRetry(toApiError(response, errorBody), attempt)
          : false;

        const isStatusRetryable = config.retryableStatusCodes.includes(status);

        if (attempt < maxRetries && (isExplicitRetry || isStatusRetryable)) {
          const delay = calculateDelay(attempt, config, retryAfterMs);
          console.warn(`[apiClient] HTTP ${status} on ${method} ${endpoint}. Retrying in ${Math.round(delay)}ms (attempt ${attempt + 1}/${maxRetries})...`);
          await sleep(delay, options?.signal);
          attempt++;
          continue;
        }

        throw toApiError(response, errorBody);
      }

      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        return (await response.json()) as T;
      }

      return (await response.text()) as unknown as T;
    } catch (err: unknown) {
      if (timeoutId) clearTimeout(timeoutId);

      // Caller explicitly aborted request -> bubble up without retry
      if (options?.signal?.aborted) {
        throw err;
      }

      const isNetwork = isNetworkError(err);
      const isCustomRetry = config.shouldRetry ? config.shouldRetry(err, attempt) : false;

      if (attempt < maxRetries && !(err instanceof ApiError) && (isCustomRetry || isNetwork)) {
        const delay = calculateDelay(attempt, config, null);
        const errMsg = err instanceof Error ? err.message : String(err);
        console.warn(`[apiClient] Connection failure on ${method} ${endpoint}: ${errMsg}. Retrying in ${Math.round(delay)}ms (attempt ${attempt + 1}/${maxRetries})...`);
        await sleep(delay, options?.signal);
        attempt++;
        continue;
      }

      if (err instanceof ApiError) {
        throw err;
      }

      const errMsg = err instanceof Error ? err.message : 'Unknown connection error';
      throw new ApiError(0, 'CONNECTION_ERROR', errMsg, `Network connection failed on ${method} ${endpoint}: ${errMsg}`, true);
    }
  }
}

export const apiClient = {
  get: <T>(endpoint: string, options?: RequestOptions): Promise<T> =>
    request<T>(endpoint, { ...options, method: 'GET' }),

  post: <T>(endpoint: string, body?: unknown, options?: RequestOptions): Promise<T> =>
    request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    }),

  put: <T>(endpoint: string, body?: unknown, options?: RequestOptions): Promise<T> =>
    request<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    }),

  patch: <T>(endpoint: string, body?: unknown, options?: RequestOptions): Promise<T> =>
    request<T>(endpoint, {
      ...options,
      method: 'PATCH',
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    }),

  /** Raw streaming response (Server-Sent Events over fetch). Not retried and not timed out. */
  stream: async (endpoint: string, signal?: AbortSignal): Promise<Response> => {
    const response = await fetch(`${API_BASE}${endpoint}`, { credentials: 'include', signal });
    if (!response.ok) throw toApiError(response, await response.text().catch(() => ''));
    return response;
  },

  delete: <T>(endpoint: string, options?: RequestOptions): Promise<T> =>
    request<T>(endpoint, { ...options, method: 'DELETE' }),
};
