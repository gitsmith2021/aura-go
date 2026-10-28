# Aura Go — food delivery platform (Phase 1)

Monorepo for CS Bio Plants' delivery marketplace. **Read `CLAUDE.md` first** — it holds the architecture, business rules and conventions. Screen spec: `docs/design/screens.md`.

| Path | What |
|---|---|
| `apps/customer` | Expo (React Native) customer app — Android |
| `apps/rider` | Expo rider app — Android |
| `apps/web` | Next.js admin + merchant console |
| `packages/shared` | Design tokens, i18n strings, env schema, Supabase client factory, DB types |
| `supabase/` | Migrations, Edge Functions, seed, CLI config |

## First-time setup (Windows, PowerShell)

```powershell
corepack enable            # gives you pnpm (Node 20+ required)
pnpm install
```

Env files (not committed — ask Smith for values, or copy from `.env.example` in each app):
`apps/web/.env.local`, `apps/customer/.env`, `apps/rider/.env`.

## Run

```powershell
pnpm dev:web        # http://localhost:3000
pnpm dev:customer   # scan the QR with Expo Go on an Android phone
pnpm dev:rider
pnpm check          # lint + type-check + tests (run before every commit)
```

## Database (Supabase staging: `aurago-staging`, Mumbai)

```powershell
npx supabase login
npx supabase link --project-ref hsapbgynsjyuubkigncd
npx supabase db push          # apply new migrations
$env:SUPABASE_PROJECT_ID="hsapbgynsjyuubkigncd"; pnpm db:types
```

Never edit an applied migration — add a new file. Never point local dev at production.
