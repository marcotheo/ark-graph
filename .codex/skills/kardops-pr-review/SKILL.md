---
name: kardops-pr-review
description: Review KardOps pull requests and diffs against repo conventions and business invariants. Use when reviewing a PR, examining a changeset before merge, or when the user asks for a code review. Inspect surrounding implementation, not only changed lines.
---

# KardOps PR review

Read the surrounding files, not just the hunk. Check neighbors in the same domain (`schema.ts` section, service folder, contract, web feature). Use `kardops-feature`, `kardops-database`, `kardops-domain-modeling`, and `kardops-deployment` as convention references — do not paste those docs into the review.

If the diff touches product quantities, units, preferred display units, document items, inventory movements, or balances, use `kardops-quantity-units` and review the full flow against `docs/implementation-rules.md`.

Do not leave noisy comments for subjective style, import order, or formatting.

## How to review

1. Identify domains and layers in the diff
2. Open the unchanged neighbor (router, atomic, contract, table-list) and compare
3. Trace tenant scope, transactions, and side effects across the call chain
4. Report only issues that meet the bars below

## Severity

### Critical — must fix

- Data corruption: direct `inventory_balance` qty writes, money via raw floats in payment/invoice flows, unscoped deletes
- Auth gaps: new procedures not going through `createAuthenticatedImplementer` / `authed`, trusting client `organizationId`
- Broken tenant isolation: queries/writes missing `eq(table.organizationId, organizationId)` on org-scoped tables
- Unsafe migrations: destructive SQL, unique indexes that existing/soft-deleted rows violate, `onDelete` changes on populated FKs
- Production-breaking infra: hand-edited `apps/api/infra/domains.ts` / `api.ts` routes, SST `protect`/`removal`/`domain` changes, workflow secret/stage changes

### High

- Business invariant violations (wrong lifecycle, inventory posted twice or not at all, client-supplied totals persisted when the service derives them)
- Transaction boundary wrong (multi-table write not in `db.transaction`, inventory movement without `tx`)
- Contract drift: Valibot schema / router / web client / `orpc-client.ts` out of sync
- Broken domain relationships (invoice without sales order, stock-out item on the wrong branch, parent/child expense mismatch)
- Serious regressions in existing list/create/detail behavior

### Medium

- Wrong service file (`orchestration` vs `atomic` vs `queries` vs `nucleus`)
- Duplicated business logic that already lives in a nucleus
- Missing validation that neighboring endpoints already enforce
- Missing tests **only where tests already exist** (API has none; do not demand a new framework)
- Significant N+1 or unbounded list queries vs existing pagination

### Low

- Maintainability, naming consistency, comments
- Style — skip unless it hides a real bug

## KardOps-specific checks

| Area          | What to verify                                                                                                                                        |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tenant scope  | Session org only; global tables (`unitOfMeasure` null org, `stockOutReason`) not force-scoped                                                         |
| Service split | Reads in `queries.ts`; single-entity writes in `atomic.ts`; cross-service in `orchestration.ts`                                                       |
| Manifest      | New domain added to `architecture/manifest.ts`, `routes/registry.ts`, `routes/openapi-router.ts`; folder name = manifest key; **no** manual SST route |
| Contracts     | Exported from `packages/api-contracts/src/index.ts`; web `createUtils` added                                                                          |
| Soft delete   | Matches that table (`isDeleted` vs `deletedAt` vs hard delete)                                                                                        |
| Money / stock | `@utils/money` in payment/invoice math; movements via `inventory/movement.atomic.ts`                                                                  |
| Frontend      | Thin routes, `useAppForm` for new forms, `ERPTable` + `useFilters`, no hand-edit of `routeTree.gen.ts`                                                |

## Comment format

- 🔴 **Critical**
- 🟠 **High**
- 🟡 **Medium**
- 🟢 **Low** (optional; omit if purely stylistic)

Each comment: what is wrong, why it matters in this domain, and the neighbor file that shows the expected pattern. If you did not open the neighbor, do not claim the pattern.
