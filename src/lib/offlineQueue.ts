import AsyncStorage from '@react-native-async-storage/async-storage'
import NetInfo from '@react-native-community/netinfo'
import { AppState } from 'react-native'
import { create } from 'zustand'

import {
  CompleteScheduledItemDocument,
  CreateFoodLogEntryDocument,
  SkipScheduledItemDocument,
} from '@/graphql/generated/graphql'

import { apolloClient } from './apolloClient'

// SPEC.md §7.2: "queue mutations (ticks, food logs) locally... and flush on
// reconnect" — AsyncStorage is SPEC's own named choice over MMKV/a full
// sync-DB like WatermelonDB for v1. Each entry is one already-built Apollo
// mutation (document + variables); replay preserves FIFO order and a queued
// entry is only ever dropped after its mutation actually succeeds, so a
// tick made offline can't silently vanish.
const STORAGE_KEY = 'trainfuel_offline_mutation_queue'

type QueuedMutationKind = 'completeScheduledItem' | 'skipScheduledItem' | 'createFoodLogEntry'

const DOCUMENT_BY_KIND = {
  completeScheduledItem: CompleteScheduledItemDocument,
  skipScheduledItem: SkipScheduledItemDocument,
  createFoodLogEntry: CreateFoodLogEntryDocument,
} as const

export interface QueuedMutation {
  id: string
  kind: QueuedMutationKind
  variables: Record<string, unknown>
  createdAt: number
}

interface OfflineQueueState {
  pending: QueuedMutation[]
  isFlushing: boolean
  hydrated: boolean
  hydrate: () => Promise<void>
  enqueue: (kind: QueuedMutationKind, variables: Record<string, unknown>) => Promise<void>
  flush: () => Promise<void>
}

async function persist(pending: QueuedMutation[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(pending))
}

export const useOfflineQueueStore = create<OfflineQueueState>((set, get) => ({
  pending: [],
  isFlushing: false,
  hydrated: false,

  hydrate: async () => {
    const raw = await AsyncStorage.getItem(STORAGE_KEY)
    set({ pending: raw ? (JSON.parse(raw) as QueuedMutation[]) : [], hydrated: true })
    // A queue restored from a previous session may already be flushable.
    void get().flush()
  },

  enqueue: async (kind, variables) => {
    const entry: QueuedMutation = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      kind,
      variables,
      createdAt: Date.now(),
    }
    const pending = [...get().pending, entry]
    set({ pending })
    await persist(pending)
    // Best-effort immediate attempt — if we're actually online (the caller
    // only enqueues after a failed mutation, but a flaky blip can recover
    // instantly), no need to wait for the next foreground/reconnect event.
    void get().flush()
  },

  // Replays queued mutations strictly in order via the same Apollo client
  // used everywhere else, so results still land in cache/refetch normally.
  // Stops (rather than skipping) on the first failure — retrying a later
  // entry ahead of an earlier one could apply a food log or a session tick
  // out of order, which SPEC.md never asks for and isn't worth the
  // complexity to get right.
  flush: async () => {
    if (get().isFlushing) return
    set({ isFlushing: true })
    try {
      while (get().pending.length > 0) {
        const [next, ...rest] = get().pending
        try {
          // The three queued mutation kinds have different variable shapes,
          // so this generic replay loop can't be typed per-call the way
          // each original call site is — each entry's `variables` was
          // already built against the correct generated type at its own
          // enqueue() call site (see index.tsx/diary.tsx), so the cast here
          // is re-asserting a shape that's already been checked once, not
          // bypassing type-checking on unvalidated input.
          await apolloClient.mutate({
            mutation: DOCUMENT_BY_KIND[next.kind],
            variables: next.variables,
          } as Parameters<typeof apolloClient.mutate>[0])
        } catch {
          // Network or server error — leave `next` (and everything after
          // it) queued and try again on the next flush trigger.
          return
        }
        set({ pending: rest })
        await persist(rest)
      }
    } finally {
      set({ isFlushing: false })
    }
  },
}))

let listenersRegistered = false

/**
 * Loads any queue persisted from a previous session and wires up the two
 * flush triggers SPEC.md §7.2 asks for: app foreground and network
 * reconnect. Idempotent — safe to call once per app session (from the
 * authenticated root layout), registering listeners only the first time.
 */
export function initOfflineQueue(): void {
  void useOfflineQueueStore.getState().hydrate()

  if (listenersRegistered) return
  listenersRegistered = true

  AppState.addEventListener('change', (state) => {
    if (state === 'active') void useOfflineQueueStore.getState().flush()
  })

  NetInfo.addEventListener((state) => {
    if (state.isConnected && state.isInternetReachable !== false) {
      void useOfflineQueueStore.getState().flush()
    }
  })
}
