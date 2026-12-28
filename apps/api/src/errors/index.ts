/**
 * Public API for the error handling pipeline.
 *
 * Import everything your code needs from `@errors`:
 *
 * ```ts
 * // Throw in services / repositories:
 * import { NotFoundError, ConflictError } from '@errors';
 *
 * // Register in the oRPC handler:
 * import { appErrorInterceptor, classifyAndLogInterceptor } from '@errors';
 *
 * // Register in Hono:
 * import { globalErrorHandler } from '@errors';
 * ```
 */

// Application error classes
export {
  AppError,
  type AppErrorCode,
  NotFoundError,
  ConflictError,
  BadRequestError,
  ValidationError,
  UnauthorizedError,
  ForbiddenError,
  UnprocessableError,
  InternalError,
} from "./app-error";

// Classifier
export {
  classifyError,
  appErrorToOrpcCode,
  orpcCodeToHttpStatus,
  type ClassifiedError,
} from "./classifier";

export { toContentfulStatusCode } from "./http-status";

// Hono handler + logging utilities
export {
  globalErrorHandler,
  buildErrorResponse,
  logStructuredError,
  type ApiErrorResponse,
  type ErrorLogContext,
} from "./handler";

// oRPC interceptors
export { appErrorInterceptor, classifyAndLogInterceptor } from "./interceptors";
