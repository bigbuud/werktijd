import { db } from "./db.server";

export interface HealthResult {
  ok: boolean;
  status: 200 | 503;
}

/**
 * Antwoordt enkel "ok" als de app echt met de database kan praten (select 1).
 * Een statische pagina is hiervoor niet genoeg: de app-container kan prima antwoorden
 * terwijl de database weg of vastgelopen is.
 */
export async function checkHealth(
  query: () => Promise<unknown> = async () => (await db())`select 1`,
  timeoutMs = 3000,
): Promise<HealthResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      query(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("database antwoordt niet")),
          timeoutMs,
        );
      }),
    ]);
    return { ok: true, status: 200 };
  } catch (err) {
    console.error(
      "healthz: database niet bereikbaar:",
      err instanceof Error ? err.message : err,
    );
    return { ok: false, status: 503 };
  } finally {
    clearTimeout(timer);
  }
}
