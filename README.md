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
  app/
    _layout.tsx           Root layout — Apollo + TanStack Query providers, auth bootstrap/redirect
    login.tsx             Login screen
    (app)/                Tab group (Today/Diary/Activities/Plan/Settings)
      _layout.tsx          Tab navigator
      index.tsx            Today — tick/skip scheduled items
      diary.tsx            Food diary — search, quantity, barcode scan, meal-slot totals
      activities.tsx       Completed history + unmatched-activity linking
      plan.tsx             Training block view + generate-plan form
      settings.tsx         Profile, Strava/Hevy connect, sign out
  lib/
    apolloClient.ts        Apollo Client + auth header link
  store/
    auth.ts                Zustand store: token + user (SecureStore-backed)
  graphql/
    operations/            .graphql operation files (source of truth for codegen)
    generated/              codegen output (gitignored)
```

## Known backend gaps (not fixable from this repo alone)

- **No server-side barcode lookup.** `Food.barcode` exists in the schema but `searchFoods` only does text search — there's no `foodByBarcode` query or `createFood`/`createCustomFood` mutation, despite `FoodSource.CUSTOM` existing. The Diary screen's barcode scanner therefore just feeds the scanned digits into `searchFoods` as a text query, which only matches if that exact code happens to already be indexed in a food's name — unreliable. Needs a trainfuel api change (either a barcode-arg on search, or a custom-food creation path from an Open Food Facts lookup) before barcode scanning is actually reliable.
- **No per-activity detail query.** `unmatchedExternalActivities` lists unmatched activities, but there's no way to fetch a single `ExternalActivity` (with distance/pace/HR) once it's matched to a `ScheduledItem` — `Completion.externalActivityId` isn't resolvable further. The Activities screen's history list only shows what `ScheduledItem`/`Completion` already exposes (title, date, source) — no distance/pace stat grid like the donor app's activity-detail screen.
- **Strava connect is web-mediated, not a true native OAuth flow.** `STRAVA_OAUTH_REDIRECT_URI` is fixed to the web app's `/settings` page (there's no mobile-specific callback registered with Strava). Settings' "Connect Strava" button opens the OAuth URL in an in-app browser and just refetches status on return — the actual `connectStrava` code exchange happens server-side when the redirect lands on the web app, not from this app directly. Works, but means a user has to have the web app reachable to complete the connection.
- **Mobile profile creation isn't built.** `saveProfile` requires `sex`/`birthDate`/`heightCm` already set — the Settings screen's profile form can only edit an *existing* profile (created via the web app's onboarding flow), not create one from scratch on mobile yet.
