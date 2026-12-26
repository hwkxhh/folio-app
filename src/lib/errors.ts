/** An error whose message is safe to show to the user. Anything else becomes a generic 500. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

// Used for "does not exist" AND "not shared with you", so an outsider cannot
// discover which document ids are real.
export const notFound = () =>
  new AppError(404, "not_found", "This document doesn't exist, or it isn't shared with you.");
