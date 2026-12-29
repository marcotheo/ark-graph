# Graph Report - ark-graph  (2026-12-29)

## Corpus Check
- 135 files · ~27,626 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 8 file(s) not represented in the graph (top: (none) 8)

## Summary
- 933 nodes · 1390 edges · 71 communities (58 shown, 13 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 21 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0b4be8e9`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ThemeProvider.tsx
- devDependencies
- api/package.json
- auth.ts
- KardOps web (`kardops-fe`)
- Button
- KardOps database
- package.json
- compilerOptions
- marketing/package.json
- shared-app.ts
- app-error.ts
- components.json
- web/package.json
- api.ts
- marketing/tsconfig.json
- routeTree.gen.ts
- astro.config.mjs
- compilerOptions
- Domains
- tasks
- devDependencies
- compilerOptions
- compilerOptions
- scripts
- classifier.ts
- api-contracts/package.json
- vite.config.ts
- Workflow
- scripts
- 0000_auth.sql
- KardOps PR review
- KardOps deployment
- Stage-based orchestration
- .prettierrc.json
- allowBuilds
- pipe.ts
- KardOps backend service pattern
- AGENTS.md
- canonical
- common.ts
- tsconfig.json
- engines
- ingestion/package.json
- human-ai-pair-programming/SKILL.md
- kardops-quantity-units/SKILL.md
- mount-openapi-router.test.ts
- sign-in/social-media.tsx
- errors/index.ts
- compilerOptions
- Milestone 1 — Event-driven ingestion infrastructure
- ingestion-contracts/package.json
- compilerOptions
- web/package.json
- index.test.ts
- architecture.md
- authenticated-procedures.ts
- @tanstack/react-devtools
- Ark Graph architecture
- _mainlayout.tsx
- shared-config.ts
- create-app.ts
- routes/health/index.ts
- utils/types.ts
- Ark Graph overview
- Ark Graph
- tailwindcss@^4.1.18

## God Nodes (most connected - your core abstractions)
1. `Button()` - 15 edges
2. `scripts` - 14 edges
3. `AppError` - 13 edges
4. `compilerOptions` - 13 edges
5. `scripts` - 13 edges
6. `compilerOptions` - 12 edges
7. `scripts` - 12 edges
8. `hono` - 11 edges
9. `compilerOptions` - 11 edges
10. `compilerOptions` - 11 edges

## Surprising Connections (you probably didn't know these)
- `Styling` --references--> `cn()`  [INFERRED]
  .codex/skills/kardops-feature/web.md → apps/web/src/lib/utils.ts
- `Service files` --references--> `NotFoundError`  [INFERRED]
  .codex/skills/kardops-feature/api.md → apps/api/src/errors/app-error.ts
- `Service files` --references--> `Transaction`  [INFERRED]
  .codex/skills/kardops-feature/api.md → apps/api/src/db/index.ts
- `Router` --references--> `createAuthenticatedImplementer()`  [INFERRED]
  .codex/skills/kardops-feature/api.md → apps/api/src/architecture/orpc/authenticated-procedures.ts
- `Critical — must fix` --references--> `createAuthenticatedImplementer()`  [INFERRED]
  .codex/skills/kardops-pr-review/SKILL.md → apps/api/src/architecture/orpc/authenticated-procedures.ts

## Import Cycles
- None detected.

## Communities (71 total, 13 thin omitted)

### Community 0 - "ThemeProvider.tsx"
Cohesion: 0.16
Nodes (14): getStoredTheme(), getSystemTheme(), resolveTheme(), Theme, ThemeContext, ThemeContextValue, ThemeProvider(), useTheme() (+6 more)

### Community 1 - "devDependencies"
Cohesion: 0.11
Nodes (21): devDependencies, @astrojs/check@0.9.9, eslint@^10, @eslint/js@^10, eslint-plugin-react-hooks@^7.1.1, eslint-plugin-react-refresh@^0.5.2, globals@^17, prettier@^3.8.3 (+13 more)

### Community 2 - "api/package.json"
Cohesion: 0.05
Nodes (48): dependencies, better-auth@^1.4.18, dotenv@^17.3.1, hono@^4.12.0, @hono/node-server@^1.19.11, @orpc/contract@2.0.0-beta.18, @orpc/json-schema@2.0.0-beta.18, @orpc/openapi@2.0.0-beta.18 (+40 more)

### Community 3 - "auth.ts"
Cohesion: 0.07
Nodes (27): drizzle-orm@0.45.2, account, session, user, verification, db, DbTransaction, DbType (+19 more)

### Community 4 - "KardOps web (`kardops-fe`)"
Cohesion: 0.07
Nodes (30): formatJSONError(), Aliases, Contracts (`packages/api-contracts`), Database (wiring only), Errors, KardOps API, Router, Additional resources (+22 more)

### Community 5 - "Button"
Cohesion: 0.18
Nodes (11): radix-ui@^1.4.3, Button(), buttonVariants, Input(), TooltipContent(), authClient, cn(), getBaseURL() (+3 more)

### Community 6 - "KardOps database"
Cohesion: 0.17
Nodes (12): Transaction, Commands, Files, FKs and indexes, IDs, KardOps database, Migrations and seeds, Money, quantities, timestamps (+4 more)

### Community 7 - "package.json"
Cohesion: 0.07
Nodes (29): author, description, devDependencies, prettier@^3.7.4, turbo@^2.9.18, typescript@5.9.3, engines, node (+21 more)

### Community 8 - "compilerOptions"
Cohesion: 0.08
Nodes (24): compilerOptions, composite, declaration, declarationMap, outDir, rootDir, exclude, extends (+16 more)

### Community 9 - "marketing/package.json"
Cohesion: 0.14
Nodes (19): dependencies, react@^19.2.6, react-dom@^19.2.6, sst@^4.17.0, tailwindcss@^4, @tailwindcss/vite@^4, @types/react@^19, @types/react-dom@^19 (+11 more)

### Community 10 - "shared-app.ts"
Cohesion: 0.17
Nodes (16): defineDomain(), DomainDefinition, createDomainLambdaHandler(), DomainName, AUTH_OPENAPI_SPEC_PATH, createScalarHtml(), mountOpenApiDocs(), OPENAPI_DOCS_PATH (+8 more)

### Community 11 - "app-error.ts"
Cohesion: 0.16
Nodes (9): router, AppError, BadRequestError, ConflictError, ForbiddenError, InternalError, NotFoundError, UnprocessableError (+1 more)

### Community 12 - "components.json"
Cohesion: 0.10
Nodes (19): aliases, components, hooks, lib, ui, utils, iconLibrary, registries (+11 more)

### Community 13 - "web/package.json"
Cohesion: 0.11
Nodes (19): dependencies, better-auth@^1.4.18, clsx@^2.1.1, @fontsource/inter@^5.2.8, lucide-react@^0.545.0, react-dom@^19.2.0, sst@4.5.12, @tailwindcss/vite@^4.1.18 (+11 more)

### Community 14 - "api.ts"
Cohesion: 0.19
Nodes (7): api, sharedRouteConfig, domainRoutes, configure(), lambdaEnvironment, LambdaEnvironment, run()

### Community 15 - "marketing/tsconfig.json"
Cohesion: 0.11
Nodes (17): compilerOptions, composite, declaration, declarationMap, outDir, rootDir, exclude, extends (+9 more)

### Community 16 - "routeTree.gen.ts"
Cohesion: 0.07
Nodes (27): router, @tanstack/react-router, Register, Route, Route, FileRoutesByFullPath, FileRoutesById, FileRoutesByTo (+19 more)

### Community 17 - "astro.config.mjs"
Cohesion: 0.33
Nodes (4): astro@^7.0.4, @astrojs/react@^6.0.0, astro, @astrojs/react

### Community 18 - "compilerOptions"
Cohesion: 0.12
Nodes (15): compilerOptions, allowImportingTsExtensions, jsx, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch (+7 more)

### Community 19 - "Domains"
Cohesion: 0.12
Nodes (15): Branches, Cross-cutting, Customers and suppliers, Do not invent, Document numbers, Domains, Expenses and bills, Inventory hub (+7 more)

### Community 20 - "tasks"
Cohesion: 0.12
Nodes (15): dependsOn, env, inputs, outputs, dependsOn, cache, persistent, dependsOn (+7 more)

### Community 21 - "devDependencies"
Cohesion: 0.13
Nodes (15): devDependencies, jsdom@^27.0.0, shadcn@^3.8.5, tw-animate-css@^1.4.0, @types/node@^22.10.2, @types/react@^19.2.0, @types/react-dom@^19.2.0, vitest@^3.0.5 (+7 more)

### Community 22 - "compilerOptions"
Cohesion: 0.13
Nodes (14): compilerOptions, composite, declaration, declarationMap, emitDeclarationOnly, module, moduleResolution, outDir (+6 more)

### Community 23 - "compilerOptions"
Cohesion: 0.14
Nodes (13): compilerOptions, module, moduleResolution, noEmit, paths, skipLibCheck, strict, target (+5 more)

### Community 24 - "scripts"
Cohesion: 0.14
Nodes (14): scripts, astro, build, build:types, check-types, deploy:dev, deploy:production, dev (+6 more)

### Community 25 - "classifier.ts"
Cohesion: 0.14
Nodes (15): AppErrorCode, appErrorCodeToHttpStatus(), appErrorMapper, ClassifiedError, ErrorMapper, fallbackMapper, getPostgresCode(), isPostgresError() (+7 more)

### Community 26 - "api-contracts/package.json"
Cohesion: 0.17
Nodes (12): dependencies, valibot@^1.4.2, exports, valibot, name, private, scripts, build (+4 more)

### Community 27 - "vite.config.ts"
Cohesion: 0.17
Nodes (11): @tanstack/router-plugin@^1.132.0, @tanstack/devtools-vite@^0.3.11, vite@^7.1.7, vite-tsconfig-paths@^5.1.4, @vitejs/plugin-react@^5.0.4, config, @tanstack/devtools-vite, @tanstack/router-plugin (+3 more)

### Community 28 - "Workflow"
Cohesion: 0.17
Nodes (11): 1. Linear issue, 2. Acceptance criteria, 3. Relevant domain, 4. Existing implementation, 5. Affected layers, 6. Implementation plan, 7. Implementation, 8. Verification (+3 more)

### Community 29 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, build, check-types, deploy:dev, deploy:production, dev, preview, remove:dev (+2 more)

### Community 30 - "0000_auth.sql"
Cohesion: 0.33
Nodes (7): "account", account_userId_idx, "session", session_userId_idx, "user", "verification", verification_identifier_idx

### Community 31 - "KardOps PR review"
Cohesion: 0.20
Nodes (9): Comment format, Critical — must fix, High, How to review, KardOps PR review, KardOps-specific checks, Low, Medium (+1 more)

### Community 32 - "KardOps deployment"
Cohesion: 0.25
Nodes (7): Domains, GitHub Actions, Infra conventions, KardOps deployment, Safe verification, Secrets and variables, SST apps and stages

### Community 33 - "Stage-based orchestration"
Cohesion: 0.25
Nodes (7): Avoid, Correctness rules (non-negotiable), Deriving stages, Example: consolidating duplicated branches, Review checklist, Stage-based orchestration, Target shape

### Community 34 - ".prettierrc.json"
Cohesion: 0.29
Nodes (6): endOfLine, printWidth, semi, singleQuote, tabWidth, trailingComma

### Community 35 - "allowBuilds"
Cohesion: 0.40
Nodes (4): allowBuilds, esbuild, msw, packages

### Community 36 - "pipe.ts"
Cohesion: 0.24
Nodes (10): ingestionCluster, ingestionVpc, createPipeRole(), ingestionRoleTransforms, ingestionPipe, policy, role, ingestionDeadLetterQueue (+2 more)

### Community 37 - "KardOps backend service pattern"
Cohesion: 0.50
Nodes (3): Choose the workflow owner, KardOps backend service pattern, Organize a growing domain

### Community 46 - "ingestion/package.json"
Cohesion: 0.11
Nodes (21): dependencies, ingestion-contracts@workspace:*, valibot@^1.4.2, devDependencies, esbuild@^0.21.4, @types/node@^22.10.0, vitest@^3.2.7, esbuild (+13 more)

### Community 49 - "mount-openapi-router.test.ts"
Cohesion: 0.23
Nodes (13): createOrpcContext(), OrpcContext, mountOpenApiRouter(), handleRequest(), contract, failure, os, valibotJsonSchemaConverter (+5 more)

### Community 50 - "sign-in/social-media.tsx"
Cohesion: 0.24
Nodes (10): Separator(), EmailPasswordSignIn(), SocialMediaSignIn(), signInWithGoogle(), EmailPasswordSignUp(), SocialMediaSignUp(), signUpWithGoogle(), getFrontendAuthCallbackURL() (+2 more)

### Community 51 - "errors/index.ts"
Cohesion: 0.32
Nodes (12): appErrorToOrpcCode(), classifyError(), ApiErrorResponse, buildErrorResponse(), ErrorLogContext, globalErrorHandler(), logger, logStructuredError() (+4 more)

### Community 52 - "compilerOptions"
Cohesion: 0.14
Nodes (13): compilerOptions, composite, emitDeclarationOnly, module, moduleResolution, outDir, rootDir, skipLibCheck (+5 more)

### Community 53 - "Milestone 1 — Event-driven ingestion infrastructure"
Cohesion: 0.12
Nodes (16): Acceptance scenarios, Decisions before rollout, Deferred scope, Event intake and message contract, Failure handling and replay, Implementation phases and acceptance gates, Milestone 1 — Event-driven ingestion infrastructure, Objective and boundaries (+8 more)

### Community 54 - "ingestion-contracts/package.json"
Cohesion: 0.17
Nodes (12): dependencies, valibot@^1.4.2, exports, valibot, name, private, scripts, build (+4 more)

### Community 55 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, composite, declarationMap, emitDeclarationOnly, module, moduleResolution, outDir, rootDir (+4 more)

### Community 56 - "web/package.json"
Cohesion: 0.15
Nodes (12): class-variance-authority@^0.7.1, react@^19.2.0, sonner@^2.0.7, tailwind-merge@^3.5.0, imports, react, name, private (+4 more)

### Community 57 - "index.test.ts"
Cohesion: 0.16
Nodes (7): event, fixture, id, IngestionEvent, ingestionEventSchema, revision, serializeIngestionMessage()

### Community 58 - "architecture.md"
Cohesion: 0.33
Nodes (3): DomainRoute, DOMAIN_MANIFEST, app

### Community 59 - "authenticated-procedures.ts"
Cohesion: 0.31
Nodes (7): applyRequireAuth(), AuthenticatedRouterImplementer, createAuthenticatedImplementer(), createAuthenticatedProcedures(), OrpcImplementer, AuthenticatedOrpcContext, UnauthorizedError

### Community 61 - "Ark Graph architecture"
Cohesion: 0.22
Nodes (9): 1. Event processing · milestone one, 2. Ingestion · planned, 3. Graph and persistence · planned, 4. Retrieval · planned, Ark Graph architecture, Implemented foundation, Open decisions, Scaling, reliability and cost (+1 more)

### Community 62 - "_mainlayout.tsx"
Cohesion: 0.36
Nodes (6): @tanstack/react-query@^5.90.21, TooltipProvider(), queryClient, MainLayout(), Route, @tanstack/react-query

### Community 63 - "shared-config.ts"
Cohesion: 0.33
Nodes (5): certificateArn, frontendUrls, fullDomain, rootDomain, subdomain

### Community 64 - "create-app.ts"
Cohesion: 0.47
Nodes (3): createApp(), openapiRouter, domains

### Community 65 - "routes/health/index.ts"
Cohesion: 0.53
Nodes (3): healthDomain, handler, getHealth()

### Community 66 - "utils/types.ts"
Cohesion: 0.40
Nodes (4): BaseService, PaginatedResult, SelectOption, Service files

### Community 67 - "Ark Graph overview"
Cohesion: 0.40
Nodes (5): Ark Graph overview, Design principles, Milestones, Objectives and capabilities, Problem

### Community 68 - "Ark Graph"
Cohesion: 0.40
Nodes (4): Ark Graph, Local development, Optional Google login, Verification

## Knowledge Gaps
- **1 isolated node(s):** `astro/tsconfigs/strict`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 454 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **13 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@tanstack/react-router` connect `routeTree.gen.ts` to `ThemeProvider.tsx`, `Button`, `web/package.json`, `sign-in/social-media.tsx`, `web/package.json`, `_mainlayout.tsx`?**
  _High betweenness centrality (0.063) - this node is a cross-community bridge._
- **What connects `astro/tsconfigs/strict` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `devDependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.11255411255411256 - nodes in this community are weakly interconnected._
- **Why does `astro` connect `astro.config.mjs` to `marketing/package.json`?**
  _High betweenness centrality (0.041) - this node is a cross-community bridge._
- **Should `api/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.05142857142857143 - nodes in this community are weakly interconnected._
- **Why does `@astrojs/react` connect `astro.config.mjs` to `marketing/package.json`?**
  _High betweenness centrality (0.041) - this node is a cross-community bridge._
- **Should `auth.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07195121951219512 - nodes in this community are weakly interconnected._