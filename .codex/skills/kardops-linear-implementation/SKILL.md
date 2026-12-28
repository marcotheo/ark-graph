---
name: kardops-linear-implementation
description: Implement KardOps work that starts from a Linear issue. Use when the user pastes a Linear URL/id, mentions a Linear ticket, or asks to implement an issue. Turns the issue into acceptance criteria, a domain-aware plan, implementation, verification, and a PR-ready summary.
---

# Linear → KardOps implementation

Use this workflow when work originates from Linear. After planning, implement with `kardops-feature` (and `kardops-database` / `kardops-domain-modeling` / `kardops-deployment` as needed). Review with `kardops-pr-review` before merge.

The repo README lists Linear as the issue tracker. **No Linear ticket IDs, labels, estimate fields, or workflow state names are defined in this repository.** Do not invent them. If Linear tools exist in the session, use them to read the issue and comments. If they do not, use only the issue text/URL the user provided.

## Workflow

```
Linear issue
  → acceptance criteria
  → relevant domain
  → existing implementation
  → affected layers
  → implementation plan
  → implementation
  → verification
  → PR-ready summary
```

### 1. Linear issue

- Capture identifier, title, description, and comments you can actually see
- If a tool can fetch the issue, do that before coding
- If the issue is thin, treat missing acceptance criteria as unknown — ask only when blocked, otherwise inspect related code

### 2. Acceptance criteria

Rewrite the issue as a short checklist of observable outcomes (API behavior, UI, data). Separate:

- **Required** (stated in the issue)
- **Implied by existing code** (only after you have opened the neighbor implementation)
- **Out of scope** (do not gold-plate)

### 3. Relevant domain

Map the issue to an existing domain folder. If it involves stock, payments, invoice totals, or status transitions, read `kardops-domain-modeling` before coding. If the mapping is unclear, inspect `apps/api/src/db/schema.ts` section headers and `apps/web/src/features/` — do not invent a domain.

### 4. Existing implementation

Open the closest existing slice and copy it. Search:

- `packages/api-contracts/src/`
- `apps/api/src/services/<kebab-domain>/`
- `apps/api/src/routes/<camelDomain>/`
- `apps/web/src/features/<domain>/`
- Related Linear/GitHub issues or PRs **if those tools are available** — do not fabricate prior-art

### 5. Affected layers

Tick only what the issue needs:

- Database (`kardops-database`)
- Contracts + API + web (`kardops-feature`)
- Business invariants / side effects (`kardops-domain-modeling`)
- SST / workflows / env (`kardops-deployment`)

### 6. Implementation plan

A short ordered plan (files, not essays). Call out transaction boundaries and inventory/money side effects before writing them.

### 7. Implementation

Follow `kardops-feature`. New domains **must** be added to `DOMAIN_MANIFEST` (that is feature work, not infra). Do not edit `apps/api/infra/**`, SST configs, workflows, or secrets unless the issue explicitly requires it (`kardops-deployment`).

### 8. Verification

There is no API unit-test suite. Web has a `test` script (`vitest run`) but no domain test files in-repo as of this skill.

```bash
pnpm --filter api check-types
pnpm --filter kardops-fe check-types
```

If you changed `schema.ts`: `pnpm db:generate` and read the SQL. Do not run `db:migrate` against a shared/prod database unless the user asked.

### 9. PR-ready summary

Include: Linear identifier (if known), what changed per layer, acceptance-criteria status, verification run, and follow-ups that were **out of scope**. Do not invent a Linear status transition unless a Linear tool actually performed it.
