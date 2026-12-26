import { describe, expect, it } from "vitest";
import { forwardedIp, withSecurityHeaders } from "@/server/security";

describe("beveiliging", () => {
  it("negeert adressen die de bezoeker zelf meestuurt", () => {
    expect(forwardedIp("1.2.3.4, 9.9.9.9")).toBe("9.9.9.9");
    expect(forwardedIp("1.2.3.4, 9.9.9.9, 10.0.0.1", 2)).toBe("9.9.9.9");
    expect(forwardedIp("9.9.9.9", 3)).toBe("9.9.9.9");
    expect(forwardedIp(undefined)).toBeUndefined();
  });
  it("zet de headers, en HSTS enkel over HTTPS", () => {
    const res = withSecurityHeaders(new Response("x", { status: 201 }), false);
    expect(res.status).toBe(201);
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Strict-Transport-Security")).toBeNull();
    expect(
      withSecurityHeaders(new Response("x"), true).headers.get("Strict-Transport-Security"),
    ).toContain("max-age");
  });
});
