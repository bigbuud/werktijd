import { UserError } from "./errors";

// Eenvoudige begrenzing van mislukte pogingen, in het geheugen van deze server.
const attempts = new Map<string, { count: number; resetAt: number }>();

const MAX_FAILURES = 8;
const WINDOW_MS = 15 * 60 * 1000;

export function assertNotLimited(key: string): void {
  const entry = attempts.get(key);
  if (!entry) return;
  if (entry.resetAt < Date.now()) {
    attempts.delete(key);
    return;
  }
  if (entry.count >= MAX_FAILURES) {
    throw new UserError("Te veel mislukte pogingen. Probeer het over een kwartier opnieuw.");
  }
}

export function recordFailure(key: string): void {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.resetAt < now) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
  if (attempts.size > 5000) {
    for (const [k, v] of attempts) if (v.resetAt < now) attempts.delete(k);
  }
}

export function clearFailures(key: string): void {
  attempts.delete(key);
}
