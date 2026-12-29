# Hevy Labs Experiment

An experimental suite of tools built on the [Hevy API](https://developers.hevy.com) for the Hevy Labs Prize Challenge, powered by Next.js (App Router), Vercel, and [`@rtkelly-labs/design-system`](https://github.com/rtkelly-labs/design-system).

## Foundations Included

- **Stateless Hevy OAuth 2.0**: Server-side authorization code exchange (`https://hevy.com/oauth/authorize` -> `https://hevy.com/api/token`), automatic token refresh, CSRF `state` verification, and AES-256-GCM encrypted `HttpOnly` session cookies (no database required).
- **Instant Synthetic Demo Mode**: Toggle a deterministic 8-week training dataset directly in the UI so judges and developers can test every module without configuring API keys.
- **Typed Hevy API v1 Client**: Full TypeScript types and client methods for `user/info`, `workouts`, `workouts/events`, `routines`, `routine_folders`, `exercise_templates`, `exercise_history`, and `body_measurements`.
- **Experiment Registry Shell**: Add new prototypes under `src/experiments/` and register them in `src/lib/experiments/registry.ts` to plug directly into the `AppShell` navigation, scope indicators, and shared synced data layer.
- **Design-System Guardrails**: Role-addressed styling (`midnight` and `sketch` themes) verified at zero colour violations via `pnpm check:tokens`.

## Local Development

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Open `http://localhost:3000`. Even with `.env.local` empty, click **Enter Demo Mode** in the topbar or overview to explore the workbench immediately.

Try the [Gym World lighting field guide](docs/gym-world-lighting.md) to compare effects on the same miniature scene.

## Connecting Hevy OAuth (`developers.hevy.com`)

1. Create an OAuth application in the [Hevy Developer Portal](https://developers.hevy.com).
2. Add your redirect URIs:
   - Local: `http://localhost:3000/api/auth/callback`
   - Vercel: `https://<your-vercel-domain>/api/auth/callback`
3. Select the least-privilege scopes matching `HEVY_OAUTH_SCOPES` (defaults to `read-workout read-routine`).
4. Set `HEVY_CLIENT_ID`, `HEVY_CLIENT_SECRET`, and a 32+ byte `SESSION_SECRET` (`openssl rand -base64 32`) in `.env.local` and in Vercel Project Settings -> Environment Variables.

## Validation

```bash
pnpm typecheck
pnpm lint
pnpm check:tokens
pnpm test
pnpm build
```
