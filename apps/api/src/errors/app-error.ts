/**
 * Transport-agnostic application error hierarchy.
 *
 * These classes are the single source of truth for business-layer exceptions.
 * They carry no knowledge of HTTP, oRPC, or any transport protocol.
 * The global error pipeline (classifier + handler) is solely responsible for
 * translating these into the correct HTTP status code and response shape.
 */

// ---------------------------------------------------------------------------
// Error codes
// ---------------------------------------------------------------------------

export type AppErrorCode =
  | "NOT_FOUND"
  | "CONFLICT"
  | "BAD_REQUEST"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "INTERNAL_ERROR"
  | "UNPROCESSABLE";

// ---------------------------------------------------------------------------
// Base class
// ---------------------------------------------------------------------------

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly details: Record<string, unknown>;

  constructor(
    code: AppErrorCode,
    message: string,
    details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.details = details;
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}

// ---------------------------------------------------------------------------
// Common subtypes
// ---------------------------------------------------------------------------

/**
 * The requested resource does not exist. Maps to HTTP 404.
 */
export class NotFoundError extends AppError {
  constructor(
    message = "Resource not found.",
    details?: Record<string, unknown>,
  ) {
    super("NOT_FOUND", message, details);
  }
}

/**
 * The resource already exists or a uniqueness constraint was violated.
 * Maps to HTTP 409.
 */
export class ConflictError extends AppError {
  constructor(
    message = "Resource already exists.",
    details?: Record<string, unknown>,
  ) {
    super("CONFLICT", message, details);
  }
}

/**
 * The request is malformed or contains invalid data. Maps to HTTP 400.
 */
export class BadRequestError extends AppError {
  constructor(message = "Bad request.", details?: Record<string, unknown>) {
    super("BAD_REQUEST", message, details);
  }
}

/**
 * Input schema validation failed (e.g. Valibot). Maps to HTTP 400.
 *
 * Use `details.issues` to carry structured validation errors.
 */
export class ValidationError extends AppError {
  constructor(
    message = "Validation failed.",
    details?: Record<string, unknown>,
  ) {
    super("VALIDATION_ERROR", message, details);
  }
}

/**
 * The caller is not authenticated. Maps to HTTP 401.
 */
export class UnauthorizedError extends AppError {
  constructor(message = "Unauthorized.", details?: Record<string, unknown>) {
    super("UNAUTHORIZED", message, details);
  }
}

/**
 * The caller is authenticated but not permitted to perform this action.
 * Maps to HTTP 403.
 */
export class ForbiddenError extends AppError {
  constructor(message = "Forbidden.", details?: Record<string, unknown>) {
    super("FORBIDDEN", message, details);
  }
}

/**
 * The entity state or business rule makes the request unprocessable.
 * Maps to HTTP 422.
 */
export class UnprocessableError extends AppError {
  constructor(
    message = "Unprocessable request.",
    details?: Record<string, unknown>,
  ) {
    super("UNPROCESSABLE", message, details);
  }
}

/**
 * An unexpected internal failure. Maps to HTTP 500.
 *
 * Only throw this when you explicitly need to signal an internal error from
 * business code. Most unexpected errors should bubble up naturally and be
 * classified by the global pipeline.
 */
export class InternalError extends AppError {
  constructor(
    message = "An internal error occurred.",
    details?: Record<string, unknown>,
  ) {
    super("INTERNAL_ERROR", message, details);
  }
}
