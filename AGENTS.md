# AGENTS.md

Experimental Hevy API tool suite built for the Hevy Labs Prize Challenge.

Stack: Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, `@rtkelly-labs/design-system`, Vitest, Vercel.

## Standards

- **Design system contract**: Import `@rtkelly-labs/design-system/styles.css` once in `src/app/globals.css`. Never hardcode hex/RGB colours, raw Tailwind palette classes (`bg-cyan-500`, `text-gray-400`), or `dark:` variants; always address colours by semantic role (`bg-surface-base`, `bg-surface-raised`, `text-content-primary`, `text-content-muted`, `border-edge-strong`, `text-intent-success`, etc.). `pnpm check:tokens` fails on any violation.
- **Auth & privacy**: Never commit real tokens, API keys, or personal workout data. OAuth tokens live exclusively in encrypted `HttpOnly` cookies on the server; client components talk only to `/api/*` routes. Demo mode uses strictly synthetic data (`src/lib/hevy/demo-data.ts`).
- **Least-privilege OAuth**: Only request Hevy OAuth scopes that active lab modules actually use.
- **Adding an experiment**:
  1. Register the module metadata in `src/lib/experiments/registry.ts`.
  2. Add its route under `src/app/lab/<slug>/page.tsx` and feature code under `src/experiments/<slug>/`.
  3. Consume `getHevyContext()` on the server (or `/api/hevy/snapshot` on the client) so every experiment automatically works in both OAuth and Demo modes.

## Commands

```bash
pnpm install
pnpm dev            # Next.js dev server on http://localhost:3000
pnpm typecheck      # tsc --noEmit
pnpm lint           # eslint --max-warnings 0 .
pnpm check:tokens   # @rtkelly-labs/design-system colour-role scan
pnpm test           # vitest run
pnpm build          # next build
pnpm verify         # all of the above
```
