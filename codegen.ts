import type { CodegenConfig } from '@graphql-codegen/cli'

// The kitkaboodle API disables GraphQL introspection in production by
// default (Cedar's own sensible default, not something this app configured)
// so codegen can't point at the deployed trainfuel.adamtunchay.dev URL.
// Instead it introspects a locally running `yarn cedar dev` api (run that
// in the kitkaboodle repo before running `npm run codegen` here) — still
// always reflects the real schema, no manual copy step, just needs the api
// dev server up. Override with CODEGEN_SCHEMA_URL to point elsewhere.
const schemaUrl = process.env.CODEGEN_SCHEMA_URL ?? 'http://localhost:8911/graphql'

const config: CodegenConfig = {
  schema: schemaUrl,
  documents: ['src/**/*.graphql', 'src/**/*.{ts,tsx}'],
  generates: {
    './src/graphql/generated/': {
      preset: 'client',
      config: {
        // Without this, DateTime/Date/Time scalars come through as
        // `unknown`, forcing an `as string` cast at every `new Date(...)`
        // call site. The api serializes all of them as ISO strings (or
        // plain YYYY-MM-DD for Date) over the wire, so `string` is the
        // honest client-side type. JSON/JSONObject stay loosely typed
        // (Food.per100, FoodLogEntry.nutrients) since their shape is
        // genuinely dynamic per SPEC.md §3.4 — see api/src/graphql's own
        // JSON scalar comments.
        scalars: {
          DateTime: 'string',
          Date: 'string',
          Time: 'string',
          JSON: 'Record<string, any>',
          JSONObject: 'Record<string, any>',
        },
      },
    },
  },
}

export default config
