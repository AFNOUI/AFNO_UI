/**
 * The engine's built-in `fetch` transport for row actions — zero runtime
 * dependencies. This is what every install gets by default.
 *
 * Projects that need axios, interceptors or auth-refresh supply their own from
 * the variant's `services.ts` via `TableTransportProvider`; they never edit
 * this file. See AI_AGENT_RULES § R-53 / § R-54.
 */
import type { RowActionResult, TableRequest, TableTransport } from "./types";

/**
 * Never rejects — row actions report failure through `RowActionResult` so the
 * caller can decide whether to roll back and how loudly to complain.
 */
export function runTableRequest(request: TableRequest): Promise<RowActionResult> {
  const { label } = request;
  return fetch(request.url, {
    method: request.method,
    headers: request.headers,
    body: request.body,
  })
    .then((res) =>
      // Keep the real HTTP status (the axios transport does); 0 means "no
      // response at all" and is reserved for the network failure below.
      res.ok
        ? { ok: true, status: res.status, label }
        : { ok: false, status: res.status, error: new Error(`HTTP ${res.status}`), label },
    )
    .catch((e: unknown) => ({
      ok: false,
      status: 0,
      error: e instanceof Error ? e : new Error("network error"),
      label,
    }));
}

export const fetchTableTransport: TableTransport = runTableRequest;
