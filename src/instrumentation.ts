import type { Instrumentation } from "next";

/** Sends every server error to the activity log, with the page but not the address's query. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { log } = await import("./lib/log");
  await log("error", { ok: false, detail: `${request.method} ${context.routePath}: ${error instanceof Error ? error.message : "unknown"}` });
};
