# KardOps web (`kardops-fe`)

Package name is `kardops-fe`. Filter with `pnpm --filter kardops-fe`.

## Layout

```
apps/web/src/
├── routes/_mainlayout/_authenticated/   # protected pages (file-based)
├── features/<domain>/                   # UI + types only
│   ├── types.ts
│   └── components/                      # table-list, table-filter, create-form, details
├── components/shared/                   # erp-table, side-sheet-form, form, confirmation-dialog
├── components/page-header/
├── components/layout/                   # AppShell, Sidebar
├── components/ui/                       # shadcn
└── lib/orpc-client.ts                   # one client per contract
```

Routes stay thin: header, filters, sheet/create trigger. Features own queries and mutations. Do not put route files inside `features/`.

Never edit `apps/web/src/routeTree.gen.ts` — TanStack Router regenerates it.

## oRPC client

Add an explicit export in `apps/web/src/lib/orpc-client.ts`. Clients are not auto-discovered.

```ts
export const widgetClient = createUtils(widgets);
```

```tsx
const list = useQuery(
  widgetClient.list.queryOptions({
    input: { page, pageSize, filters: queryFilters },
  }),
);

const create = useMutation(widgetClient.create.mutationOptions());
queryClient.invalidateQueries({ queryKey: widgetClient.key() });
```

Dev: Vite proxies `/api` to `VITE_API_URL` or `http://localhost:3000`. Leave `VITE_API_URL` unset locally so cookies stay same-origin.

## Feature types

```ts
import { widgets } from "api-contracts";
import type { ContractOutputs } from "@/lib/contract-types";

type WidgetOutputs = ContractOutputs<typeof widgets>;
export type Widget = WidgetOutputs["list"]["items"][number];
```

## Must-reuse components

| Use                 | Import                                                                                               |
| ------------------- | ---------------------------------------------------------------------------------------------------- |
| List table          | `ERPTable`, `ERPTablePagination`, `DEFAULT_ERP_TABLE_PAGE_SIZE` from `@/components/shared/erp-table` |
| Page title          | `PageHeader` from `@/components/page-header`                                                         |
| Create/edit sheet   | `SideSheetForm` from `@/components/shared/side-sheet-form`                                           |
| Forms               | `useAppForm` from `@/components/shared/form`                                                         |
| Destructive confirm | `ConfirmationDialog` from `@/components/shared/confirmation-dialog`                                  |

Do not invent a shared filters package. Each feature owns `table-filter.tsx` plus a `*FiltersToQuery` / `*FiltersToListInput` helper.

## List page shell

Canonical copy: `apps/web/src/routes/_mainlayout/_authenticated/branches.tsx`.

```tsx
export const Route = createFileRoute("/_mainlayout/_authenticated/widgets")({
  component: RouteComponent,
});

const { filters, setFilters } = useFilters<WidgetTableFilters>({
  Route: Route as any,
});
```

`useFilters` (`apps/web/src/stores/use-filters.ts`) syncs chips to URL search. The `Route as any` cast is required — most list routes have no `validateSearch`.

`table-list.tsx` owns `page` / `pageSize` (default `DEFAULT_ERP_TABLE_PAGE_SIZE` = 10), resets page when filters change, and binds `ERPTablePagination` to API `page`, `pageSize`, `total`, `totalPages`. Pagination is server-side.

## Forms

New forms use `@tanstack/react-form` via `useAppForm` + `form.AppField` (see `features/customers/components/create-form.tsx` or `features/products/components/create-form.tsx`). Older forms use raw `useForm`; do not copy that for new work.

Validate with inline `validators: { onChange: ({ value }) => string | undefined }`. No Zod.

On success: toast (`sonner`), invalidate `widgetClient.key()`, close the sheet or navigate away. Format API errors with `formatJSONError` from `@/lib/utils`.

Guard on `useAuthStore((s) => s.authSession?.data?.session.activeOrganizationId)` when the form needs an org.

## Auth

- Session: `apps/web/src/lib/auth-client.ts` + Zustand `apps/web/src/stores/auth-stores.ts`
- Guard: `routes/_mainlayout/_authenticated.tsx` — no session → `/sign-in`; no active org → `/onboarding`
- After sign-in, use `window.location.href` (full reload) so the cookie session is established

## Nav

Add items to `navigationGroups` in `apps/web/src/components/layout/Sidebar.tsx`. Onboarding hides the sidebar.

## Styling

Tailwind v4 tokens in `apps/web/src/styles.css`. List pages: `space-y-6`, card wrapper `rounded-lg border border-border bg-card`, compact table rows. Use `cn()` from `@/lib/utils`.
