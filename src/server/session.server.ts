import {
  deleteCookie,
  getCookie,
  getRequestHeader,
  getRequestProtocol,
  setCookie,
} from "@tanstack/react-start/server";

import type { SessionInfo } from "../lib/types";
import { UserError } from "./errors";
import { randomToken, sha256Hex } from "./crypto.server";
import { db } from "./db.server";

const COOKIE = "wt_session";
// Hoe lang je ingelogd blijft (wachtwoord + 2FA-code worden pas daarna opnieuw gevraagd).
// Standaard 365 dagen; aanpasbaar met SESSION_DAYS. Browsers houden cookies maximaal ~400 dagen bij.
const SESSION_DAYS = Math.min(Math.max(Number(process.env["SESSION_DAYS"]) || 365, 1), 395);
const TTL_SECONDS = SESSION_DAYS * 24 * 60 * 60;

function isSecureRequest(): boolean {
  const forced = process.env["COOKIE_SECURE"];
  if (forced === "true") return true;
  if (forced === "false") return false;
  const proto = getRequestHeader("x-forwarded-proto")?.split(",")[0]?.trim();
  return (proto ?? getRequestProtocol()) === "https";
}

/**
 * Maakt een nieuwe sessie en zet de cookie. Een bestaande sessie wordt vervangen.
 * `aal2` = true als er geen tweede stap nodig is (gebruiker heeft 2FA niet aangezet).
 */
export async function createSession(userId: string, aal2: boolean): Promise<void> {
  const sql = await db();
  await destroySession();
  await sql`delete from sessions where expires_at < now()`;
  const token = randomToken();
  await sql`
    insert into sessions (id, user_id, aal2, expires_at)
    values (${sha256Hex(token)}, ${userId}, ${aal2}, now() + ${TTL_SECONDS} * interval '1 second')
  `;
  setCookie(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(),
    path: "/",
    maxAge: TTL_SECONDS,
  });
}

export async function destroySession(): Promise<void> {
  const token = getCookie(COOKIE);
  if (token) {
    const sql = await db();
    await sql`delete from sessions where id = ${sha256Hex(token)}`;
  }
  deleteCookie(COOKIE, { path: "/" });
}

export interface ActiveSession extends SessionInfo {
  sessionId: string;
}

export async function currentSession(): Promise<ActiveSession | null> {
  const token = getCookie(COOKIE);
  if (!token) return null;
  const sql = await db();
  const sessionId = sha256Hex(token);
  const [row] = await sql<
    {
      aal2: boolean;
      id: string;
      email: string;
      display_name: string;
      role: "admin" | "user";
      must_change_password: boolean;
      totp_confirmed: boolean;
    }[]
  >`
    select s.aal2, u.id, u.email, u.display_name, u.role, u.must_change_password, u.totp_confirmed
    from sessions s join users u on u.id = s.user_id
    where s.id = ${sessionId} and s.expires_at > now()
  `;
  if (!row) return null;
  return {
    sessionId,
    aal2: row.aal2,
    user: {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      role: row.role,
      mustChangePassword: row.must_change_password,
      totpConfirmed: row.totp_confirmed,
    },
  };
}

/** Voor stappen vóór de 2FA-code (enkel de code zelf invoeren). */
export async function requireSession(): Promise<ActiveSession> {
  const s = await currentSession();
  if (!s) throw new UserError("Niet ingelogd.");
  return s;
}

/** Voor alles met gegevens: enkel met een bevestigde 2FA-code. */
export async function requireAal2(): Promise<ActiveSession> {
  const s = await requireSession();
  if (!s.aal2) throw new UserError("2FA-code is nog niet bevestigd.");
  return s;
}

export async function requireAdmin(): Promise<ActiveSession> {
  const s = await requireAal2();
  if (s.user.role !== "admin") throw new UserError("Geen toegang.");
  return s;
}

export async function markAal2(sessionId: string): Promise<void> {
  const sql = await db();
  await sql`update sessions set aal2 = true where id = ${sessionId}`;
}
