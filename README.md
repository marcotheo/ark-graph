# Ark Graph

Ark Graph currently supports authentication only. The pnpm and Turborepo workspace contains a Hono API, a TanStack React app, an Astro landing page and shared HTTP validators in `packages/api-contracts`.

## Local development

Use Node 24 or newer, pnpm 11.12.0 and PostgreSQL. Start with a **new, empty database**. The initial migration creates the Better Auth user, account, session and verification tables.

```sh
pnpm install --frozen-lockfile
createdb ark_graph
cp apps/api/.env.examples apps/api/.env
openssl rand -hex 32
```

Set `BETTER_AUTH_SECRET` in `apps/api/.env` to the generated value. Adjust both database URLs for your local credentials. Keep `SSL_DISABLED=true` for local databases without TLS only.

```sh
pnpm db:migrate
pnpm dev:local
```

Open [the web app](http://localhost:5173) and select **Sign up**. A successful signup or login opens the protected home page. Reload to check the session, then sign out. The Vite server proxies `/api` to port 3000. The API also exposes [health](http://localhost:3000/health) and [local API docs](http://localhost:3000/docs).

Use `pnpm dev` to include the [marketing site](http://localhost:4321). For standalone production builds, set `VITE_API_URL` in the web app and `PUBLIC_APP_URL` in marketing.

### Optional Google login

Configure `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the API and set `VITE_GOOGLE_AUTH=true` in the web app. Register the API origin with the callback path `/api/auth/callback/google`. Locally this is `http://localhost:3000/api/auth/callback/google`. Restart both apps after changing these values.

## Verification

```sh
pnpm check-types
pnpm lint
pnpm test
pnpm build
```

Lint runs the marketing workspace's ESLint configuration. Tests run in the API and web workspaces. To also check the SST infrastructure types, generate local provider declarations before the TypeScript project build.

```sh
pnpm --filter api exec sst install --stage local
pnpm build:types
```
