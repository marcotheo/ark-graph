---
name: kardops-feature
description: Primary skill for implementing KardOps features across api-contracts, apps/api, and apps/web (oRPC, Valibot, TanStack). Use when adding or changing an endpoint, list page, form, route, service, or contract. For schema/migrations use kardops-database; for inventory, money, or status lifecycles use kardops-domain-modeling. Do not use for PR-only review or deploy-only work.
---

# KardOps feature work

KardOps is a pnpm + Turborepo monorepo (`kardops`). Features are vertical slices: **contract → API → web**. Copy a neighbor domain. Do not invent new stacks. Do not copy `branch` create/orchestration for a domain that does not own inventory.

This skill is the implementation entry point. Read a specialized skill when the work hits that layer — do not re-derive those rules here.

| Work                                                                                | Skill                           |
| ----------------------------------------------------------------------------------- | ------------------------------- |
| Schema, indexes, migrations, seeds, soft-delete, money columns                      | `kardops-database`              |
| Ownership, lifecycles, inventory/finance side effects                               | `kardops-domain-modeling`       |
| Product quantities, unit conversions, preferred display units, inventory quantities | `kardops-quantity-units`        |
| Linear issue → plan → PR-ready summary                                              | `kardops-linear-implementation` |
| Reviewing a changeset before merge                                                  | `kardops-pr-review`             |
| SST stages, GitHub Actions, secrets, domains                                        | `kardops-deployment`            |

## Stack (do not substitute)

| Layer     | Use                                                    | Do not use                    |
| --------- | ------------------------------------------------------ | ----------------------------- |
| Contracts | Valibot + `@orpc/contract` in `packages/api-contracts` | Zod                           |
| API       | Hono + oRPC OpenAPI in `apps/api`                      | tRPC, Express                 |
| DB        | Drizzle + PostgreSQL                                   | Prisma                        |
| Money     | `decimal.js` via `@utils/money` in financial services  | inventing a new money helper  |
| Web       | React 19, TanStack Router/Query/Form/Table             | react-hook-form, react-router |
| Auth      | Better Auth, cookie session, organization plugin       | JWT in localStorage           |
| UI        | Tailwind v4 + shadcn in `apps/web/src/components/ui`   | new CSS frameworks            |

Package filters: `api` (backend), `kardops-fe` (web), `astro-app` (marketing).

## Naming (gotcha)

| Thing                       | Convention                  | Example                                                        |
| --------------------------- | --------------------------- | -------------------------------------------------------------- |
| Contract folder / REST path | kebab-case plural           | `expense-parents`, `/expense-parents`                          |
| Contract export             | camelCase plural            | `expenseParents`                                               |
| Manifest + route folder     | camelCase singular          | `expenseParent` → `apps/api/src/routes/expenseParent/`         |
| Service folder              | kebab-case                  | `apps/api/src/services/expense-parent/`                        |
| Web feature folder          | kebab-case, often shortened | `features/categories/` (product), `features/expense-category/` |
| Web route file              | kebab-case URL              | `routes/.../expense-categories.tsx`                            |

Payments are inconsistent on purpose: manifest/route `payment`, service `payments`, REST `/payments`. Match neighbors; do not "fix" names.

On org-scoped tables, tenant scope comes from `context.service.organizationId` (Better Auth active org). Never trust a client-supplied `organizationId`. Exceptions (`unitOfMeasure` nullable org, global `stockOutReason`): `kardops-database` — do not add org columns or filters those tables do not have.

## New-domain checklist

Copy this and track it:

```
- [ ] Tables + relations (follow kardops-database; copy a neighbor table)
- [ ] pnpm db:generate (read the SQL). Migrate only a local DB you intend; never shared/prod unless asked. CI migrates on API deploy.
- [ ] Valibot schemas + oc contracts in packages/api-contracts/src/<kebab-plural>/
- [ ] Export from packages/api-contracts/src/index.ts
- [ ] Service: types.ts, queries.ts, atomic.ts [, orchestration.ts] [, nucleus.ts]
- [ ] If inventory, money, or status rules apply, read kardops-domain-modeling first
- [ ] Route: apps/api/src/routes/<camelName>/{index,router,lambda}.ts
- [ ] Register: architecture/manifest.ts, routes/registry.ts, routes/openapi-router.ts
- [ ] Web client: export const xClient = createUtils(x) in apps/web/src/lib/orpc-client.ts
- [ ] Feature: types.ts + table-filter + table-list + create-form
- [ ] Route under apps/web/src/routes/_mainlayout/_authenticated/
- [ ] Sidebar item in apps/web/src/components/layout/Sidebar.tsx
```

Infra Lambdas are derived from `DOMAIN_MANIFEST` — do not hand-edit SST routes. Route folder name **must** match the manifest key (`src/routes/${manifestKey}/lambda.handler`). Deployment, stages, and secrets: `kardops-deployment`.

## Copy these, not abstractions

- Simple CRUD (no inventory): `apps/api/src/routes/supplier/` + `services/supplier/` + `packages/api-contracts/src/suppliers/`
- List + side-sheet create: `apps/web/src/routes/_mainlayout/_authenticated/suppliers.tsx` (same shell as `branches.tsx`)
- Full-page create: `apps/web/src/routes/_mainlayout/_authenticated/expenses/create.tsx`, `apps/web/src/routes/_mainlayout/_authenticated/bills/create.tsx`
- Detail route: `apps/web/src/routes/_mainlayout/_authenticated/customers/$customerId.tsx` → `apps/web/src/features/customers/components/details.tsx`
- Multi-step write that posts inventory: `apps/api/src/services/branch/orchestration.ts` — only if the domain should create balances
- Sales + stock side effects: inspect `apps/api/src/services/sales-order/orchestration.ts` and invoice services; do not add a new movement writer
- Money / numbering: `apps/api/src/services/payments/nucleus.ts`, `apps/api/src/services/invoice/nucleus.ts`

## Commands

```bash
pnpm --filter api check-types
pnpm --filter kardops-fe check-types
pnpm --filter api db:generate   # after schema.ts changes
```

No unit-test suite exists for API domains. Do not add a test framework unless asked. Prefer typecheck + matching an existing domain.

## Additional resources

- API, contracts, errors, and service files: [api.md](api.md)
- Web routes, clients, tables, and forms: [web.md](web.md)
