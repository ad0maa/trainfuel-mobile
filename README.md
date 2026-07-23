# TrainFuel Mobile

Expo (React Native) client for [TrainFuel](https://github.com/ad0maa/trainfuel) — nutrition tracking + running plan training. Consumes the same GraphQL API as the web app, over a bearer-token auth path (see below) instead of web's cookie session.

Kept as its own repo rather than a workspace inside the main `trainfuel` monorepo: Expo SDK 57 wants React 19 / TypeScript ~6, while the CedarJS web/api side is pinned to React 18 / TypeScript 5.9 — mixing both in one yarn install graph caused real breakage (duplicate `@cedarjs/router` instances, ~50 spurious type errors). Two repos, two independent dependency trees, no conflict.

## Setup

```bash
npm install
cp .env.example .env
```

Edit `.env` and point `EXPO_PUBLIC_API_URL` at your running Cedar API (`http://localhost:8911` for local dev — use your machine's LAN IP instead of `localhost` when testing on a physical device).

### Generate GraphQL types

This app doesn't have its own copy of the schema — it introspects a running api server (see `codegen.ts`). The **trainfuel** repo's api disables introspection in production, so point this at a local dev server, not the deployed one:

```bash
# in the trainfuel repo
yarn cedar dev api

# in this repo
npm run codegen
```

Re-run `npm run codegen` whenever the api's schema changes (new query/mutation/field). Generated types land in `src/graphql/generated/` (gitignored).

### Run

```bash
npx expo start
```

Press `i` for iOS or `a` for Android in the Metro terminal (or `npx expo run:ios` / `run:android` directly). HealthKit will require a development build later — not yet wired up.

## Architecture

| Concern | Choice | Reason |
|---|---|---|
| Routing | Expo Router (file-based) | First-class Expo support, typed routes |
| Server state | TanStack Query + Apollo Client | Apollo owns GraphQL fetching/caching; TanStack Query is available for anything non-GraphQL |
| Client state | Zustand | Auth state only — lightweight |
| Styling | NativeWind v4 | Tailwind utility classes in RN |
| GraphQL client | `@apollo/client` (v4 — React hooks live at `@apollo/client/react`, not the package root) | Same client family the web app's `@cedarjs/web` wraps internally |
| Token storage | `expo-secure-store` | Encrypted — never AsyncStorage for secrets |
| Codegen | `@graphql-codegen/client-preset`, schema via URL | No manual schema-copy step; requires the api dev server running when you regenerate |

## Auth

The api's dbAuth session is an httpOnly cookie, which doesn't carry over RN's fetch/Apollo stack. This app instead calls a `mobileLogin` mutation (api-side, see `trainfuel/api/src/services/mobileAuth/`) that verifies the same email/hashedPassword/salt and returns a signed bearer token. The token is stored via `expo-secure-store` and attached to every request as `Authorization: Bearer <token>` + `auth-provider: mobile` (see `src/lib/apolloClient.ts`).

This is a single long-lived token (30 days), no refresh pair yet — see the api-side `mobileAuthToken.ts` for the "deferred, not forgotten" note if token expiry ever becomes a real pain point.

## Project structure

```
src/
  app/                    Expo Router screens (file-based routing)
    _layout.tsx           Root layout — Apollo + TanStack Query providers, auth bootstrap/redirect
    login.tsx             Login screen
    index.tsx             Today screen (tick/skip scheduled items)
  lib/
    apolloClient.ts        Apollo Client + auth header link
  store/
    auth.ts                Zustand store: token + user (SecureStore-backed)
  graphql/
    operations/            .graphql operation files (source of truth for codegen)
    generated/              codegen output (gitignored)
```
