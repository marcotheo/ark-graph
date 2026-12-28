/**
 * Error classifier — the single source of truth for translating any unknown
 * exception into a normalised, transport-agnostic classification.
 *
 * ## Architecture
 *
 * The classifier uses a **mapper pipeline**:
 * - Each mapper declares what errors it handles (`canHandle`) and how to
 *   classify them (`map`).
 * - Mappers are evaluated in registration order; the first match wins.
 * - Adding support for a new library (Redis, AWS SDK, …) only requires
 *   registering a new mapper — the classifier itself never changes.
 *
 * ## PostgreSQL error codes
 *
 * Postgres errors are identified by their 5-character SQLSTATE code, never by
 * message string matching. Reference: https://www.postgresql.org/docs/current/errcodes-appendix.html
 */

import { ORPCError } from "@orpc/server";
import * as v from "valibot";

import { AppError, type AppErrorCode } from "./app-error";

// ---------------------------------------------------------------------------
// Classified error shape
// ---------------------------------------------------------------------------

export interface ClassifiedError {
  /** Normalised application error code (transport-agnostic). */
  code: AppErrorCode | "UNKNOWN";
  /** Safe-to-expose message for clients. */
  message: string;
  /** HTTP status code to use in the response. */
  httpStatus: number;
  /** Structured details (validation issues, field names, etc.). Never contains stack traces. */
  details: Record<string, unknown>;
  /** Original error — available for structured server-side logging only. */
  originalError: unknown;
}

// ---------------------------------------------------------------------------
// Mapper interface
// ---------------------------------------------------------------------------

interface ErrorMapper {
  canHandle(error: unknown): boolean;
  map(error: unknown): ClassifiedError;
}

// ---------------------------------------------------------------------------
// PostgreSQL SQLSTATE helpers
// ---------------------------------------------------------------------------

/** Walk the error chain to find a 5-char PostgreSQL SQLSTATE code. */
function getPostgresCode(error: unknown): string | undefined {
  let current: unknown = error;
  while (current && typeof current === "object") {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

/** Indicates whether the error originates from a Postgres/pg driver. */
function isPostgresError(error: unknown): boolean {
  return getPostgresCode(error) !== undefined;
}

// ---------------------------------------------------------------------------
// Individual mappers
// ---------------------------------------------------------------------------

/** Handles our own AppError hierarchy. */
const appErrorMapper: ErrorMapper = {
  canHandle: (e) => e instanceof AppError,
  map: (e) => {
    const err = e as AppError;
    return {
      code: err.code,
      message: err.message,
      httpStatus: appErrorCodeToHttpStatus(err.code),
      details: err.details,
      originalError: err,
    };
  },
};

/** Handles ORPCError (thrown by the auth middleware / oRPC internals). */
const orpcErrorMapper: ErrorMapper = {
  canHandle: (e) => e instanceof ORPCError,
  map: (e) => {
    const err = e as ORPCError<string, unknown>;
    const appCode = orpcCodeToAppCode(String(err.code));
    return {
      code: appCode,
      message: err.message,
      httpStatus: orpcCodeToHttpStatus(String(err.code)),
      details: (err.data as Record<string, unknown>) ?? {},
      originalError: err,
    };
  },
};

/** Handles Valibot ValiError (schema validation failures). */
const valibotErrorMapper: ErrorMapper = {
  canHandle: (e) => v.isValiError(e),
  map: (e) => {
    const err = e as v.ValiError<
      v.BaseSchema<unknown, unknown, v.BaseIssue<unknown>>
    >;
    const issues = v.flatten(err.issues);
    return {
      code: "VALIDATION_ERROR",
      message: "Validation failed.",
      httpStatus: 400,
      details: { issues },
      originalError: err,
    };
  },
};

/** Handles PostgreSQL / Drizzle database errors using SQLSTATE codes. */
const postgresErrorMapper: ErrorMapper = {
  canHandle: isPostgresError,
  map: (e) => {
    const pgCode = getPostgresCode(e) ?? "";

    // Map SQLSTATE → application semantics
    switch (pgCode) {
      // 23505 unique_violation
      case "23505":
        return {
          code: "CONFLICT",
          message: "A resource with this value already exists.",
          httpStatus: 409,
          details: { pgCode },
          originalError: e,
        };

      // 23503 foreign_key_violation
      case "23503":
        return {
          code: "CONFLICT",
          message:
            "This operation would violate a referential integrity constraint.",
          httpStatus: 409,
          details: { pgCode },
          originalError: e,
        };

      // 23502 not_null_violation
      case "23502":
        return {
          code: "BAD_REQUEST",
          message: "A required field is missing.",
          httpStatus: 400,
          details: { pgCode },
          originalError: e,
        };

      // 23514 check_violation
      case "23514":
        return {
          code: "BAD_REQUEST",
          message: "The provided value violates a data constraint.",
          httpStatus: 400,
          details: { pgCode },
          originalError: e,
        };

      // 22P02 invalid_text_representation (e.g. invalid UUID format)
      case "22P02":
        return {
          code: "BAD_REQUEST",
          message: "Invalid input format.",
          httpStatus: 400,
          details: { pgCode },
          originalError: e,
        };

      // 22007 invalid_datetime_format
      case "22007":
        return {
          code: "BAD_REQUEST",
          message: "Invalid date/time format.",
          httpStatus: 400,
          details: { pgCode },
          originalError: e,
        };

      // 40001 serialization_failure / 40P01 deadlock_detected
      case "40001":
      case "40P01":
        return {
          code: "INTERNAL_ERROR",
          message: "A transient database conflict occurred. Please retry.",
          httpStatus: 500,
          details: { pgCode },
          originalError: e,
        };

      // Connection / unavailability errors (08xxx)
      default:
        if (pgCode.startsWith("08")) {
          return {
            code: "INTERNAL_ERROR",
            message: "Database connection error.",
            httpStatus: 503,
            details: { pgCode },
            originalError: e,
          };
        }

        return {
          code: "INTERNAL_ERROR",
          message: "A database error occurred.",
          httpStatus: 500,
          details: { pgCode },
          originalError: e,
        };
    }
  },
};

/** Catch-all mapper for unknown exceptions. Always maps to 500. */
const fallbackMapper: ErrorMapper = {
  canHandle: () => true,
  map: (e) => ({
    code: "UNKNOWN",
    message: "An unexpected error occurred.",
    httpStatus: 500,
    details: {},
    originalError: e,
  }),
};

// ---------------------------------------------------------------------------
// Classifier
// ---------------------------------------------------------------------------

const mappers: ErrorMapper[] = [
  appErrorMapper,
  orpcErrorMapper,
  valibotErrorMapper,
  postgresErrorMapper,
  fallbackMapper,
];

/**
 * Classify any thrown value into a normalised {@link ClassifiedError}.
 *
 * Evaluation order: AppError → ORPCError → Valibot → Postgres → fallback.
 *
 * @example
 * ```ts
 * const classified = classifyError(thrownValue);
 * // classified.httpStatus, classified.code, classified.message …
 * ```
 */
export function classifyError(error: unknown): ClassifiedError {
  for (const mapper of mappers) {
    if (mapper.canHandle(error)) {
      return mapper.map(error);
    }
  }
  // Should never be reached — fallbackMapper always handles
  return fallbackMapper.map(error);
}

// ---------------------------------------------------------------------------
// Helper maps
// ---------------------------------------------------------------------------

function appErrorCodeToHttpStatus(code: AppErrorCode): number {
  switch (code) {
    case "NOT_FOUND":
      return 404;
    case "CONFLICT":
      return 409;
    case "BAD_REQUEST":
      return 400;
    case "VALIDATION_ERROR":
      return 400;
    case "UNAUTHORIZED":
      return 401;
    case "FORBIDDEN":
      return 403;
    case "UNPROCESSABLE":
      return 422;
    case "INTERNAL_ERROR":
      return 500;
    default:
      return 500;
  }
}

export function orpcCodeToHttpStatus(code: string): number {
  const appCode = orpcCodeToAppCode(code);
  if (appCode === "UNKNOWN") return 500;
  return appErrorCodeToHttpStatus(appCode);
}

function orpcCodeToAppCode(code: string): AppErrorCode | "UNKNOWN" {
  switch (code) {
    case "NOT_FOUND":
      return "NOT_FOUND";
    case "BAD_REQUEST":
      return "BAD_REQUEST";
    case "PARSE_ERROR":
      return "BAD_REQUEST";
    case "UNAUTHORIZED":
      return "UNAUTHORIZED";
    case "FORBIDDEN":
      return "FORBIDDEN";
    case "CONFLICT":
      return "CONFLICT";
    case "UNPROCESSABLE_CONTENT":
      return "UNPROCESSABLE";
    case "INTERNAL_SERVER_ERROR":
      return "INTERNAL_ERROR";
    default:
      return "UNKNOWN";
  }
}

// ---------------------------------------------------------------------------
// oRPC code mapping (used by the interceptor)
// ---------------------------------------------------------------------------

type OrpcErrorCode =
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "UNPROCESSABLE_CONTENT"
  | "INTERNAL_SERVER_ERROR";

export function appErrorToOrpcCode(code: AppErrorCode): OrpcErrorCode {
  switch (code) {
    case "NOT_FOUND":
      return "NOT_FOUND";
    case "CONFLICT":
      return "CONFLICT";
    case "BAD_REQUEST":
      return "BAD_REQUEST";
    case "VALIDATION_ERROR":
      return "BAD_REQUEST";
    case "UNAUTHORIZED":
      return "UNAUTHORIZED";
    case "FORBIDDEN":
      return "FORBIDDEN";
    case "UNPROCESSABLE":
      return "UNPROCESSABLE_CONTENT";
    case "INTERNAL_ERROR":
      return "INTERNAL_SERVER_ERROR";
    default:
      return "INTERNAL_SERVER_ERROR";
  }
}
