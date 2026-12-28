# KardOps API

Paths below are relative to the repo root unless noted.

## Service files

Every domain lives in `apps/api/src/services/<kebab-name>/`. First argument is always `BaseService` (`{ requestId?, organizationId }` from oRPC context). Pass optional `Transaction` as the last arg when called inside `db.transaction`.

| File               | Role                                                                                                       |
| ------------------ | ---------------------------------------------------------------------------------------------------------- |
| `types.ts`         | Service/DB DTOs                                                                                            |
| `queries.ts`       | Reads only. Match the neighbor `getById`: some throw `NotFoundError`, others return the row or `undefined` |
| `atomic.ts`        | Single-entity writes in one transaction                                                                    |
| `orchestration.ts` | Multi-step / cross-service writes inside `db.transaction`                                                  |
| `nucleus.ts`       | Pure calculations, numbering, mappers (no or minimal DB)                                                   |

Use orchestration only when create/update touches another service (inventory, invoices, payments). Use nucleus for document numbers and money math (`@utils/document-number`, `@utils/money`). Most CRUD domains have no orchestration and no nucleus.

Inventory is a shared submodule: `services/inventory/balance.atomic.ts`, `movement.atomic.ts`, `balance.queries.ts`.

## Errors

Import from `@errors` only. Never throw `ORPCError` from a service. Routers do not try/catch.

```ts
import { NotFoundError, ConflictError } from "@errors";

throw new NotFoundError("Branch not found.");
throw new ConflictError("A branch with this code already exists.");
```

Add a domain error only for a real business rule (see `InvalidSalesOrderStateError`). Do not add `XNotFoundError` wrappers.

Full pipeline: `apps/api/src/errors/ERRORS.md`.

## Contracts (`packages/api-contracts`)

Each domain folder:

```
schema.ts      # Valibot input/output schemas
contracts.ts   # oc procedures + OpenAPI meta
index.ts       # re-exports (optional; root index.ts always exports)
```

```ts
export const list = oc
  .meta(
    meta.path(["widgets", "list"]),
    openapi({
      method: "GET",
      path: "/widgets",
      summary: "List widgets",
      tags: ["Widgets"],
    }),
  )
  .input(ListWidgetsInputSchema)
  .output(ListWidgetsOutputSchema);

export const widgets = { list, get, create, update /* ... */ };
```

List output shape used across domains:

```ts
{
  (items, total, page, pageSize, totalPages);
}
```

HTTP query coercion helpers live in `packages/api-contracts/src/http/coercion.ts` (`httpNumber`, `httpInteger`, `httpBoolean`, `httpDate`). Prefer oRPC Smart Coercion at the HTTP boundary.

Export the contract object and schemas from `packages/api-contracts/src/index.ts`.

## Router

```ts
const { authed } = createAuthenticatedImplementer(widgetsContract);

export const widgetRouter = authed.router({
  list: authed.list.handler(async ({ context, input }) => {
    return widgetQueries.list(context.service, input);
  }),
  create: authed.create.handler(async ({ context, input }) => {
    return asWidget(await widgetAtomic.create(context.service, input));
  }),
});
```

`createAuthenticatedImplementer` requires a session and non-empty `organizationId`. `pub` exists but no current router uses it. Call `atomic` for single-entity writes; call `orchestration` only when the write touches another service (see `branch/orchestration.ts`).

Cast outputs with `InferSchemaOutput<typeof WidgetSchema>` helpers (`asWidget`) the same way `routes/branch/router.ts` does.

## Register a domain

1. `apps/api/src/architecture/manifest.ts` — add `{ basePath, apiPrefix: "/api" }`. Keep this file side-effect free.
2. `apps/api/src/routes/<camelName>/index.ts` — `defineDomain` + `mountOpenApiRouter`
3. `apps/api/src/routes/<camelName>/lambda.ts` — `createDomainLambdaHandler`
4. `apps/api/src/routes/registry.ts` — push onto `domains[]` (local dev)
5. `apps/api/src/routes/openapi-router.ts` — add the implemented router for `/openapi.json`

Auth is special: `routes/auth` mounts Better Auth at `/api/auth/*` and skips oRPC.

## Database (wiring only)

Schema work belongs in `kardops-database`. For feature wiring:

- Business tables: `apps/api/src/db/schema.ts`
- Auth tables: `apps/api/src/db/auth-schema.ts`
- Relations: `apps/api/src/db/relations.ts`
- Enums / inferred types: `apps/api/src/db/types.ts` (keep frontend feature enums in sync)

Soft-delete style and org scoping are inconsistent — copy the neighbor table. Document numbers: `{PREFIX}-{branchCode}-{YYYYMMDD}-{seq}` (`apps/api/src/utils/document-number.ts`).

## Aliases

`@/*`, `@db`, `@errors`, `@services/*`, `@utils/*`. Prefer `@services/...` and `@utils/...`.
