import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { GENERIC_ERROR, UserError } from "./server/errors";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Alleen meldingen die bewust voor de gebruiker bedoeld zijn (UserError) bereiken de browser.
// Alles anders (databasefouten, bugs) wordt gelogd en vervangen door een algemene melding.
const safeErrorsMiddleware = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    try {
      return await next();
    } catch (error) {
      if (error instanceof UserError) throw error;
      if (error != null && typeof error === "object" && "statusCode" in error) {
        throw error;
      }
      console.error(error);
      throw new Error(GENERIC_ERROR);
    }
  },
);

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

// requestMiddleware runs on every request; functionMiddleware only on server functions, where
// client sendContext is unvalidated input. Append to these arrays, never replace them.
// Authentication lives in the session cookie (see src/server/session.server.ts).
export const startInstance = createStart(() => ({
  functionMiddleware: [safeErrorsMiddleware],
  requestMiddleware: [errorMiddleware, csrfMiddleware],
}));
