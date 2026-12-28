---
name: kardops-database
description: Drizzle/PostgreSQL conventions for KardOps schema, relations, indexes, tenant scoping, soft-delete, migrations, and seeds. Use when adding or changing tables, columns, FKs, indexes, migrations, or seed scripts. Not the primary skill for full-stack features or UI (use kardops-feature).
---

# KardOps database

Source of truth: neighboring tables in `apps/api/src/db/schema.ts`, not this skill. Inspect a same-domain table before introducing a new pattern. Wrong assumptions here corrupt tenant data.

If the column or table is API-visible, continue in `kardops-feature` (contract → router → web types/form). Business meaning of columns: `kardops-domain-modeling`.

## Files

| File                             | Role                                                                  |
| -------------------------------- | --------------------------------------------------------------------- |
| `apps/api/src/db/schema.ts`      | All business tables (one file, sectioned by domain)                   |
| `apps/api/src/db/auth-schema.ts` | Better Auth tables (`user`, `session`, `organization`, …)             |
| `apps/api/src/db/relations.ts`   | Drizzle `relations()` — runtime only, not in drizzle-kit schema paths |
| `apps/api/src/db/types.ts`       | `$inferSelect` + text enums (no `pgEnum`)                             |
| `apps/api/src/db/index.ts`       | `db`, `Transaction`; uses `DATABASE_URL`                              |
| `apps/api/drizzle.config.ts`     | Kit config; uses `DATABASE_URL_MIGRATIONS`                            |

`drizzle.config.ts` schema paths are `schema.ts` + `auth-schema.ts` only. After adding a table, add `relations.ts` entries and org `many()` on `organizationRelations`.

## Commands

From repo root (scripts live on package `api`):

```bash
pnpm db:generate                          # drizzle-kit generate → apps/api/drizzle/
pnpm db:migrate                           # drizzle-kit migrate (needs DATABASE_URL_MIGRATIONS)
pnpm db:seed                              # global UoM rows (needs DATABASE_URL)
pnpm --filter api db:migrate-expense-parents  # one-off backfill; requires --orgId
```

`apps/api/src/db/migrate.ts` exists but is **not** wired to `db:migrate`. CI uses `drizzle-kit migrate` (see `kardops-deployment`).

## Naming

- Postgres table: snake_case string (`"expense_parent"`)
- TS export: camelCase (`expenseParent`)
- Columns: camelCase TS → snake_case SQL (`organizationId` / `"organization_id"`)
- Indexes: snake_case (`branch_org_code_uidx`)

Copy the nearest table in `schema.ts`. Do not invent a second schema file.

## IDs

- Domain tables: `uuid("id").default(sql\`gen_random_uuid()\`).primaryKey()`
- Exception already in repo: `stockOutItem` / `stockOutReason` use `.defaultRandom()`
- Auth + `organization.id`: `text("id")` with **no** DB default
- `organizationId` FKs are `text(...)` referencing `organization.id`

No `serial` columns exist. Do not add them.

## Tenant scoping

Root business tables have `organizationId` → `organization.id` (`onDelete: "cascade"`), almost always `notNull()`.

**Exceptions — do not "fix":**

- `unitOfMeasure.organizationId` is **nullable** (`null` = global). Queries use `or(isNull(org), eq(org, organizationId))`.
- `stockOutReason` has **no** `organizationId` (shared lookup).
- Line-item / allocation tables have **no** `organizationId`; scope via the parent, always with the parent's org filter.

Services must filter `eq(table.organizationId, organizationId)` on every root read/write. Never take org from the client.

## Soft delete (inconsistent)

Match the table you are editing. Do not standardize.

| Style                 | Tables                                                                             |
| --------------------- | ---------------------------------------------------------------------------------- |
| `isDeleted` boolean   | `branch`, `product`, `workOrderTemplate`, `customerProducts`                       |
| `deletedAt` timestamp | `expense`, `expenseCategory`                                                       |
| Hard delete only      | everything else, including `expenseParent` header (children get `deletedAt` first) |

List filters are also inconsistent: expense lists default to `isNull(deletedAt)`; branch/product lists do **not** default `isDeleted: false`. Unique indexes are **not** partial — a soft-deleted `expense_category.name` still occupies `(organizationId, name)`.

## FKs and indexes

`onDelete` is mixed (`cascade`, `set null`, `restrict`, or omitted). Copy the neighbor FK; do not assume cascade.

- `inventoryMovement.productId` is `restrict`; `inventoryBalance.productId` is `cascade`
- Many UoM FKs and `payment.customerId` omit `onDelete`

Org-scoped uniques use `uniqueIndex` on `(organizationId, …)` (`branch` code, `product` sku, `inventory_balance` org+branch+product). There are no CHECK constraints and no Postgres enums.

## Money, quantities, timestamps

- Money: `decimal(..., { precision, scale: 2 })` — **strings** in TS. Compute with `@utils/money` (`decimal.js`) in financial services. Expense-parent totals currently use `Number()` — match the domain you are editing; do not silently switch.
- Defaults: `.default("0")` string literals
- Domain timestamps: `timestamp(..., { mode: "date", withTimezone: true })` + `$onUpdateFn(() => sql\`now()\`)`
- Auth timestamps: no timezone; `$onUpdate(() => new Date())`
- Line items / movements often have `createdAt` only

Enums live in `apps/api/src/db/types.ts` as const objects stored in `text` columns. Sync the matching frontend `features/*/types.ts`. `RecipeStatusEnum` has **no** recipe table — do not add recipe schema from that enum alone.

## Queries and transactions

- Import `db` / `Transaction` from `@db`
- Multi-step writes: `db.transaction`; pass `tx` into other atomics
- Prefer `db.query.*` with `where: and(eq(organizationId), …)`
- Inventory qty changes must go through `services/inventory/movement.atomic.ts` (row lock + `applyDelta`). Do not `update` `inventory_balance.quantity` directly.

## Migrations and seeds

1. Edit `schema.ts` (+ `relations.ts` / `types.ts` as needed)
2. `pnpm db:generate` and **read the SQL** before applying
3. Apply with `pnpm db:migrate` only on a local/dev database you intend. Never migrate shared/prod unless the user asked — CI runs migrate on every API deploy.

**Unsafe for an agent to do casually:**

- Destructive column drops / type changes without a backfill
- Adding a unique index that existing rows would violate (including soft-deleted names)
- Changing `onDelete` on populated FKs
- Making `organizationId` required on `unitOfMeasure` or adding org to `stockOutReason`
- Non-idempotent seed changes — `db:seed` runs on every API deploy (`onConflictDoNothing` on UoM ids)
- Pointing migrate/seed at the wrong URL (`DATABASE_URL` vs `DATABASE_URL_MIGRATIONS`)

Seeds: `apps/api/src/seeds/unit-of-measure.ts` (global UoM), `apps/api/src/seeds/migrate-expense-parents.ts` (org-scoped backfill).
