/**
 * De link naar de broncode staat niet in de code maar in REPO_URL (.env op de server).
 * Alleen een gewone https-link wordt doorgegeven; al het andere (leeg, javascript:, http:) geeft geen link.
 */
export function parseRepoUrl(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.toString() : null;
  } catch {
    return null;
  }
}
