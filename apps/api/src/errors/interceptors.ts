/**
 * oRPC interceptors for the error pipeline.
 *
 * Two interceptors are exported and should be registered together on every
 * `OpenAPIHandler` instance (see `mount-openapi-router.ts`):
 *
 * 1. `appErrorInterceptor`   — converts `AppError` (domain errors) into
 *    `ORPCError` so that oRPC emits the correct HTTP status code.
 *    PostgreSQL errors and other raw exceptions are re-thrown unchanged and
 *    handled by `classifyAndLogInterceptor` below.
 *
 * 2. `classifyAndLogInterceptor` — wraps the full request lifecycle,
 *    classifies every unhandled exception, logs it in a structured format,
 *    and converts it into an `ORPCError` so that the OpenAPI handler always
 *    produces a well-formed, consistently-shaped HTTP response.
 *
 * Registration order matters — `classifyAndLogInterceptor` must be listed
 * *before* `appErrorInterceptor` so it wraps the entire chain.
 */

import { ORPCError } from "@orpc/server";

import { AppError, type AppErrorCode } from "./app-error";
import { classifyError, appErrorToOrpcCode } from "./classifier";
import { logStructuredError } from "./handler";

// ---------------------------------------------------------------------------
// Interceptor types
// ---------------------------------------------------------------------------

interface InterceptorOptions {
  context: {
    service?: {
      requestId?: string | null;
    };
    user?: { id?: string } | null;
  };
  path?: string[];
  next: () => Promise<unknown>;
}

// ---------------------------------------------------------------------------
// Interceptor 1: AppError → ORPCError converter
//
// Runs after classifyAndLogInterceptor in the chain. It catches AppError
// specifically and converts it to ORPCError for correct HTTP status mapping.
// Other exception types pass through to classifyAndLogInterceptor.
// ---------------------------------------------------------------------------

export async function appErrorInterceptor(
  options: InterceptorOptions,
): Promise<unknown> {
  try {
    return await options.next();
  } catch (error) {
    if (error instanceof AppError) {
      throw new ORPCError(appErrorToOrpcCode(error.code), {
        message: error.message,
        data: Object.keys(error.details).length > 0 ? error.details : undefined,
      });
    }
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Interceptor 2: Classify + log all unhandled exceptions
//
// Outermost interceptor. Catches every exception that escapes the procedure
// (including those re-thrown by appErrorInterceptor), classifies it, logs a
// structured entry, and converts it to ORPCError with the correct status.
// ---------------------------------------------------------------------------

export async function classifyAndLogInterceptor(
  options: InterceptorOptions,
): Promise<unknown> {
  const { context, path, next } = options;

  try {
    return await next();
  } catch (error) {
    // If the inner interceptor already converted it to ORPCError, re-throw
    // without additional wrapping — oRPC already knows the correct status.
    if (error instanceof ORPCError) {
      const classified = classifyError(error);
      logStructuredError(error, {
        requestId: context.service?.requestId,
        path: path?.join("/"),
        userId: context.user?.id,
        errorCode: classified.code,
        httpStatus: classified.httpStatus,
        stack: error.stack,
      });
      throw error;
    }

    // Classify the raw exception and log it
    const classified = classifyError(error);

    logStructuredError(error, {
      requestId: context.service?.requestId,
      path: path?.join("/"),
      userId: context.user?.id,
      errorCode: classified.code,
      httpStatus: classified.httpStatus,
      stack: error instanceof Error ? error.stack : undefined,
    });

    const orpcCode =
      classified.code === "UNKNOWN"
        ? "INTERNAL_SERVER_ERROR"
        : appErrorToOrpcCode(classified.code as AppErrorCode);

    throw new ORPCError(orpcCode, {
      message: classified.message,
      data:
        Object.keys(classified.details).length > 0
          ? classified.details
          : undefined,
    });
  }
}
