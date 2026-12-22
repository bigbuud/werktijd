export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
  role: "admin" | "user";
  mustChangePassword: boolean;
  totpConfirmed: boolean;
}

export interface SessionInfo {
  user: SessionUser;
  /** true zodra de 2FA-code is bevestigd in deze sessie. */
  aal2: boolean;
}

/** Wat voor deeltijdse regel: na ziekte (bv. burnout) of deeltijds werken (bv. ouderschapsverlof). */
export type RuleKind = "deeltijdse prestaties" | "deeltijdswerken";
/** Welk deel van de dag de regel dekt. */
export type RulePart = "dag" | "voormiddag" | "namiddag";

/** Een terugkerende deeltijdse regel, bv. "elke woensdag voormiddag van 1 jan tot 30 jun". */
export interface ScheduleRule {
  id: string;
  kind: RuleKind;
  part: RulePart;
  /** 1 = maandag … 5 = vrijdag. */
  weekdays: number[];
  date_from: string;
  /** Leeg = loopt door tot je de regel stopzet. */
  date_to: string | null;
}

export interface ProfileData {
  displayName: string;
  email: string;
  dailyMinutes: number;
  leaveDays: number;
  recupDays: number;
  carryOverMinutes: number;
  bikeKmOneWay: number;
  bikeRate: number;
  scheduleRules: ScheduleRule[];
}

export interface EntryRow {
  date: string;
  time_in: string | null;
  time_out: string | null;
  type: string;
  comment: string;
  bike: boolean;
}

export interface AdminUserRow {
  id: string;
  email: string;
  displayName: string;
  role: "admin" | "user";
  totpConfirmed: boolean;
  createdAt: string;
}
