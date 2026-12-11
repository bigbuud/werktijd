/** Wachtwoordregels, zowel in de browser (hint) als op de server (afdwingen). */
export const PASSWORD_HINT =
  "Minstens 12 tekens, met een kleine letter, een hoofdletter, een cijfer en een speciaal teken.";

export function passwordProblem(pw: string): string | null {
  if (pw.length < 12) return "Het wachtwoord moet minstens 12 tekens hebben.";
  if (!/[a-z]/.test(pw)) return "Het wachtwoord mist een kleine letter.";
  if (!/[A-Z]/.test(pw)) return "Het wachtwoord mist een hoofdletter.";
  if (!/[0-9]/.test(pw)) return "Het wachtwoord mist een cijfer.";
  if (!/[^A-Za-z0-9]/.test(pw)) return "Het wachtwoord mist een speciaal teken (bv. ! ? # % -).";
  return null;
}
