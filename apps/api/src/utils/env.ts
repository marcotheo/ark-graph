import "dotenv/config";
import * as v from "valibot";

/**
 * Environment variable validation schema
 * Defines all required and optional environment variables with their types
 */
const envSchema = v.object({
  ROOT_DOMAIN: v.optional(v.string()),
  STAGE: v.optional(v.string()),

  // Better Auth configuration
  BETTER_AUTH_SECRET: v.pipe(v.string(), v.minLength(32)),
  GOOGLE_CLIENT_ID: v.optional(v.string()),
  GOOGLE_CLIENT_SECRET: v.optional(v.string()),

  // Database configuration
  DATABASE_URL: v.pipe(v.string(), v.minLength(1)),
  SSL_DISABLED: v.optional(v.string(), "false"),

  // Node environment
  NODE_ENV: v.optional(
    v.picklist(["development", "production", "test", "local"]),
    "development",
  ),

  // Server configuration
  PORT: v.optional(
    v.pipe(v.string(), v.regex(/^\d+$/), v.transform(Number)),
    "3000",
  ),

  // Public tunnel URLs for local development
  NGROK_URL: v.optional(v.string(), ""),
  CLOUDFLARE_TUNNEL: v.optional(v.string(), ""),
});

/**
 * Type definition for validated environment variables
 */
export type Env = v.InferOutput<typeof envSchema>;

function formatIssuePath(path: v.BaseIssue<unknown>["path"]): string {
  return path?.map((segment) => segment.key).join(".") ?? "";
}

/**
 * Validates and parses environment variables
 * Throws an error with detailed information if validation fails
 */
function validateEnv(): Env {
  const result = v.safeParse(envSchema, process.env);

  if (!result.success) {
    const errorMessage = result.issues
      .map((issue) => `${formatIssuePath(issue.path)}: ${issue.message}`)
      .join("\n");

    throw new Error(
      `Environment variable validation failed:\n${errorMessage}\n\n` +
        `Please ensure all required environment variables are set in your .env file.`,
    );
  }

  return result.output;
}

/**
 * Validated environment variables
 * Access this instead of process.env throughout the application
 */
export const env = validateEnv();

/**
 * Re-export the schema for testing or other validation needs
 */
export { envSchema };
