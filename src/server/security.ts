/**
 * Het IP-adres van de bezoeker uit X-Forwarded-For. Een bezoeker kan zelf vooraan adressen
 * meesturen; enkel wat onze eigen reverse proxy achteraan toevoegt is te vertrouwen.
 * `proxies` = aantal eigen proxy's voor de app (TRUSTED_PROXIES, standaard 1).
 */
export function forwardedIp(header: string | undefined, proxies = 1): string | undefined {
  const list = (header ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return list[Math.max(list.length - Math.max(proxies, 1), 0)];
}

/** Zet de beveiligingsheaders op een antwoord. HSTS enkel als de bezoeker via HTTPS komt. */
export function withSecurityHeaders(response: Response, https: boolean): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "same-origin");
  headers.set("Content-Security-Policy", "frame-ancestors 'none'; base-uri 'self'; object-src 'none'");
  if (https) headers.set("Strict-Transport-Security", "max-age=15552000");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
