import type { ApiError } from "./view";

/** Calls one of Lapse's own API routes and returns its JSON, or throws the route's message. */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new Error("The request did not reach Lapse. Check your connection and try again.");
  }
  const data = (await response.json().catch(() => null)) as T | ApiError | null;
  if (!response.ok || data === null) {
    throw new Error((data as ApiError | null)?.error ?? "Something went wrong. Nothing was changed.");
  }
  return data as T;
}

export const post = <T,>(path: string, payload: unknown): Promise<T> =>
  api<T>(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
