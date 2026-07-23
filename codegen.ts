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
    },
  },
}

export default config
