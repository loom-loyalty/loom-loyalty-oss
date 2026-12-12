/**
 * Brief S10: wait a busy platform out. A 429, a 5xx or a request that never answered (a network
 * error) is retried with capped exponential backoff and full jitter; anything else is final.
 */

import { SeedHttpError } from "./api.js";

export interface BackoffPolicy {
  attempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

export const DEFAULT_BACKOFF: BackoffPolicy = { attempts: 6, baseDelayMs: 500, maxDelayMs: 15_000 };

export type Sleep = (ms: number) => Promise<void>;

export const realSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function isRetryable(error: unknown): boolean {
  if (error instanceof SeedHttpError) {
    return error.status === undefined || error.status === 429 || error.status >= 500;
  }
  return error instanceof TypeError || (error instanceof Error && error.name === "AbortError");
}

export async function withRetry<T>(
  call: () => Promise<T>,
  sleep: Sleep,
  policy: BackoffPolicy = DEFAULT_BACKOFF,
  random: () => number = Math.random
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await call();
    } catch (error) {
      if (attempt >= policy.attempts || !isRetryable(error)) throw error;
      const cap = Math.min(policy.maxDelayMs, policy.baseDelayMs * 2 ** (attempt - 1));
      await sleep(Math.round(random() * cap) + 1);
    }
  }
}
