import * as SecureStore from 'expo-secure-store'
import { create } from 'zustand'

// v1 is a single long-lived bearer token, no refresh pair — see
// api/src/lib/mobileAuthToken.ts's "deferred, not forgotten" note. If token
// expiry ever becomes a real pain point (SecureStore token going stale
// mid-session), that's the place to add a refresh flow, mirroring this.
const TOKEN_KEY = 'trainfuel_mobile_token'

interface AuthUser {
  userId: string
  email: string
}

interface AuthState {
  token: string | null
  user: AuthUser | null
  isLoading: boolean
  isAuthenticated: boolean

  logIn: (token: string, user: AuthUser) => Promise<void>
  logOut: () => Promise<void>
  loadStoredToken: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set) => ({
  token: null,
  user: null,
  isLoading: true,
  isAuthenticated: false,

  logIn: async (token, user) => {
    await SecureStore.setItemAsync(TOKEN_KEY, token)
    set({ token, user, isAuthenticated: true })
  },

  logOut: async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY)
    set({ token: null, user: null, isAuthenticated: false })
  },

  loadStoredToken: async () => {
    const token = await SecureStore.getItemAsync(TOKEN_KEY)
    set({ token, isAuthenticated: !!token, isLoading: false })
  },
}))
