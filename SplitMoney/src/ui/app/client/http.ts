const BASE_URL = 'http://localhost:8080';

/** Calls the backend with the session cookie. Throws an Error carrying the server's message if it refuses. */
export async function request<T = void>(path: string, method: 'GET' | 'POST' | 'PUT' = 'GET', body?: unknown): Promise<T> {
    const response = await fetch(`${BASE_URL}${path}`, {
        method,
        credentials: 'include',
        cache: 'no-store',
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    if (!response.ok) {
        let message = `Request failed (${response.status})`;
        try {
            message = JSON.parse(text).message || message;
        } catch {
            // not a JSON body: keep the generic message
        }
        throw new Error(message);
    }
    return (text ? JSON.parse(text) : undefined) as T;
}
