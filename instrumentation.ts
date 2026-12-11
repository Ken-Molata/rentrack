export async function register() {}

export async function onRequestError(err: unknown, request: { path: string }) {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { logServerError } = await import("./lib/server-errors");
    await logServerError(err, request.path);
  }
}
