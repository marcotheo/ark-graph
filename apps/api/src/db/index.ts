import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import type { PgTransaction } from "drizzle-orm/pg-core";
import type { PostgresJsQueryResultHKT } from "drizzle-orm/postgres-js";
import type { ExtractTablesWithRelations } from "drizzle-orm";

import * as authSchema from "./auth-schema";
import { env } from "../utils/env";

const connectionString = env.DATABASE_URL;

// Create postgres connection
const sql = postgres(connectionString, {
  max: 1,
  prepare: false,
  ssl: env.SSL_DISABLED === "true" ? false : "require", // Supabase requires SSL
});

// Create drizzle instance with schema for relational queries
export const db = drizzle(sql, { schema: authSchema });

// Transaction type inferred from the adapter.
export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Export the sql client for migrations
export { sql };

// Export database types for use in services
export type DbType = typeof db;
export type Transaction = PgTransaction<
  PostgresJsQueryResultHKT,
  typeof authSchema,
  ExtractTablesWithRelations<typeof authSchema>
>;
