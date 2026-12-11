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

export interface ProfileData {
  displayName: string;
  email: string;
  dailyMinutes: number;
  leaveDays: number;
  recupDays: number;
  carryOverMinutes: number;
  bikeKmOneWay: number;
  bikeRate: number;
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
