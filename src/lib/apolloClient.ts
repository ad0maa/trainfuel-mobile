import {
  ApolloClient,
  ApolloLink,
  HttpLink,
  InMemoryCache,
} from '@apollo/client'

import { useAuthStore } from '../store/auth'

// EXPO_PUBLIC_* vars are inlined at build time by Metro (same rule the
// donor app's README documents) — never put secrets here.
const apiUrl = process.env.EXPO_PUBLIC_API_URL
if (!apiUrl) {
  throw new Error(
    'EXPO_PUBLIC_API_URL is not set — copy .env.example to .env and point it at the running Cedar API (e.g. http://localhost:8911 in dev).'
  )
}

const httpLink = new HttpLink({ uri: `${apiUrl}/graphql` })

// Attaches the two headers api/src/functions/graphql.ts's mobileAuthDecoder
// looks for: `auth-provider: mobile` picks the decoder, `Authorization:
// Bearer <token>` carries the token itself (see mobileAuthToken.ts).
const authLink = new ApolloLink((operation, forward) => {
  const token = useAuthStore.getState().token
  if (token) {
    operation.setContext(({ headers = {} }) => ({
      headers: {
        ...headers,
        Authorization: `Bearer ${token}`,
        'auth-provider': 'mobile',
      },
    }))
  }
  return forward(operation)
})

export const apolloClient = new ApolloClient({
  link: authLink.concat(httpLink),
  cache: new InMemoryCache(),
})
