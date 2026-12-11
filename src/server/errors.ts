/** Fout met een melding die bedoeld is voor de gebruiker. Alle andere fouten worden afgeschermd. */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}

export const GENERIC_ERROR = "Er ging iets mis. Probeer het later opnieuw.";
