---
name: kardops-deployment
description: KardOps SST stages, GitHub Actions deploys, domains, secrets, and infrastructure conventions. Use when changing sst.config.ts, apps/api/infra, .github/workflows, environment variables, secrets, custom domains, or when the user asks to deploy. Ordinary DOMAIN_MANIFEST domain onboarding is kardops-feature, not this skill.
---

# KardOps deployment

Be conservative. Do not casually edit production resources, secrets, database URLs, domain config, SST infra, or deploy workflows. Feature work almost never needs those files — add a domain via `DOMAIN_MANIFEST` (`kardops-feature`), not by hand-editing API Gateway routes.

## SST apps and stages

| Package      | SST `app.name`      | Config                         |
| ------------ | ------------------- | ------------------------------ |
| `api`        | `kardops-be`        | `apps/api/sst.config.ts`       |
| `kardops-fe` | `kardops-fe`        | `apps/web/sst.config.ts`       |
| `astro-app`  | `kardops-marketing` | `apps/marketing/sst.config.ts` |

All three: `protect: true` and `removal: "retain"` on **production**; other stages `removal: "remove"`.

| Stage        | API                                                                      | Web                                | Marketing                                                   |
| ------------ | ------------------------------------------------------------------------ | ---------------------------------- | ----------------------------------------------------------- |
| `local`      | `pnpm --filter api deploy:local` — **Dynamo table only**, no API Gateway | no script                          | no script                                                   |
| `dev`        | full API + Lambdas                                                       | CloudFront `app-dev.<ROOT_DOMAIN>` | `sst.config` still uses `<ROOT_DOMAIN>` (same host as prod) |
| `production` | full API                                                                 | `app.<ROOT_DOMAIN>`                | `<ROOT_DOMAIN>`                                             |

Local day-to-day is **not** an SST stage: `pnpm --filter api dev` + `pnpm --filter kardops-fe dev` (Vite `:5173`, `/api` → `localhost:3000`).

Scripts: `deploy:dev`, `deploy:production` on each app; API also has `deploy:local` / `remove:*`.

## Domains

`ROOT_DOMAIN` required for web and marketing SST. Optional for API; if unset, no custom API domain.

| Surface   | production          | other stages                |
| --------- | ------------------- | --------------------------- |
| API       | `api.<ROOT_DOMAIN>` | `api-<stage>.<ROOT_DOMAIN>` |
| Web       | `app.<ROOT_DOMAIN>` | `app-<stage>.<ROOT_DOMAIN>` |
| Marketing | `<ROOT_DOMAIN>`     | **also `<ROOT_DOMAIN>`**    |

Web build bakes `VITE_API_URL` to the matching API host (`apps/web/sst.config.ts`). CORS origins: `apps/api/infra/shared-config.ts`.

**Do not** deploy marketing `--stage dev` expecting a sandbox URL — it targets the production hostname.

## GitHub Actions

| Workflow                                 | Path filter         | Push to `main` | Manual                |
| ---------------------------------------- | ------------------- | -------------- | --------------------- |
| `.github/workflows/deploy-api.yml`       | `apps/api/**`       | **dev**        | `dev` or `production` |
| `.github/workflows/deploy-web.yml`       | `apps/web/**`       | **dev**        | `dev` or `production` |
| `.github/workflows/deploy-marketing.yml` | `apps/marketing/**` | **production** | `dev` or `production` |

API deploy **always** runs `db:migrate` then `db:seed` before SST, using `DATABASE_URL_MIGRATIONS` (seed also sets `DYNAMO_TABLE_NAME=DUMMY`). Seed must stay idempotent.

API production manual deploys are not cancelled mid-flight (`cancel-in-progress` false for that case).

## Secrets and variables

Documented in root `README.md`. Do not commit values or rotate `BETTER_AUTH_SECRET` without a session plan.

**Secrets:** `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `ACM_CERTIFICATE_ARN` (API Gateway region), `CF_ACM_CERTIFICATE_ARN` (CloudFront / us-east-1 — mapped to `ACM_CERTIFICATE_ARN` in web + marketing workflows), `DATABASE_URL`, `DATABASE_URL_MIGRATIONS`, `BETTER_AUTH_SECRET`.

**Variable:** `ROOT_DOMAIN`.

Lambda env (`apps/api/infra/lambda-env.ts`): required `DATABASE_URL`, `BETTER_AUTH_SECRET`; injected `ROOT_DOMAIN`, `STAGE`, `DYNAMO_TABLE_NAME`. Runtime local also requires `DYNAMO_TABLE_NAME` (`apps/api/src/utils/env.ts`).

Postgres is the system of record (Drizzle). DynamoDB is **audit logs only** (`apps/api/infra/storage.ts`, ElectroDB in `apps/api/src/db/dynamo.ts`).

## Infra conventions

New API domain: add `DOMAIN_MANIFEST` + `routes/<name>/lambda.ts`. `apps/api/infra/domains.ts` emits `ANY ${basePath}` and `ANY ${basePath}/{proxy+}` → `src/routes/${name}/lambda.handler`. **Do not edit `domains.ts` or the route loop in `infra/api.ts`.**

Hands-off unless the task is explicitly infra:

- `apps/api/infra/storage.ts` (Dynamo keys/GSI)
- `apps/api/infra/lambda-policies.ts` (IAM)
- `apps/api/infra/shared-config.ts` (domains, CORS)
- `apps/web/sst.config.ts` CloudFront `transform.cdn` origins (comment warns this breaks routing)
- Workflow concurrency, environments, and secret names

## Safe verification

After a **dev** deploy you were asked to run: confirm SST outputs / stage URL, `GET /health` on the API (`apps/api/src/architecture/shared-app.ts`), and that web `VITE_API_URL` matches the API stage. Do not run `sst remove` on production. Do not migrate production unless the user explicitly asked.

Production verification is read-only (status, logs, SST console). Do not "fix" prod by redeploying from an agent session.
