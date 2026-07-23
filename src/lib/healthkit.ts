import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  isHealthDataAvailableAsync,
  queryQuantitySamplesWithAnchor,
  requestAuthorization,
} from '@kingstinct/react-native-healthkit'

import type { HealthKind, HealthSampleInput } from '@/graphql/generated/graphql'
import { SyncHealthSamplesDocument } from '@/graphql/generated/graphql'

import { apolloClient } from './apolloClient'

// SPEC.md §4.5: "Read permissions v1: body mass, active energy burned...
// request-only-what's-used." Only these two — HRV/RHR/sleep are v2 kinds
// (already enumerated in the schema per SPEC's own note, but not read here).
const BODY_MASS_ID = 'HKQuantityTypeIdentifierBodyMass'
const ACTIVE_ENERGY_ID = 'HKQuantityTypeIdentifierActiveEnergyBurned'

const ANCHOR_KEY_PREFIX = 'trainfuel_healthkit_anchor_'
const ENABLED_KEY = 'trainfuel_healthkit_enabled'

async function getStoredAnchor(identifier: string): Promise<string | undefined> {
  const value = await AsyncStorage.getItem(ANCHOR_KEY_PREFIX + identifier)
  return value ?? undefined
}

async function setStoredAnchor(identifier: string, anchor: string): Promise<void> {
  await AsyncStorage.setItem(ANCHOR_KEY_PREFIX + identifier, anchor)
}

/**
 * Pulls new/changed samples for one quantity type since this device's last
 * stored anchor, batch-POSTs them via syncHealthSamples, and only advances
 * the anchor once that POST actually succeeds — a failed sync (offline,
 * server error) should re-fetch the same window next time rather than
 * silently losing samples.
 */
async function syncQuantityType(
  identifier: typeof BODY_MASS_ID | typeof ACTIVE_ENERGY_ID,
  kind: HealthKind,
  unit: 'kg' | 'kcal'
): Promise<void> {
  const anchor = await getStoredAnchor(identifier)
  const { samples, newAnchor } = await queryQuantitySamplesWithAnchor(identifier, {
    limit: 0, // no limit — anchor queries are meant to be exhaustive since the last sync
    unit,
    anchor,
  })

  if (samples.length > 0) {
    const input: HealthSampleInput[] = samples.map((sample) => ({
      kind,
      value: sample.quantity,
      unit,
      sampledAt: sample.startDate.toISOString(),
      sourceId: sample.uuid,
    }))

    await apolloClient.mutate({
      mutation: SyncHealthSamplesDocument,
      variables: { samples: input },
    })
  }

  // Advance the anchor even when this batch had zero samples — HealthKit
  // still returns a fresh (valid) anchor on an empty result, and storing it
  // keeps the next query's window tight instead of re-scanning from
  // scratch every time.
  await setStoredAnchor(identifier, newAnchor)
}

let permissionsRequested = false

/**
 * Requests read permission (once per app session — HealthKit permission
 * prompts are a one-time OS dialog anyway, but re-requesting is a needless
 * native round-trip) and syncs both tracked quantity types. Safe to call
 * from anywhere (foreground, app-state change) — it's a no-op on
 * simulators/devices without HealthKit (e.g. Android, or before a real
 * dev-client build exists).
 */
export async function syncHealthKit(): Promise<void> {
  const available = await isHealthDataAvailableAsync()
  if (!available) return

  if (!permissionsRequested) {
    await requestAuthorization({ toRead: [BODY_MASS_ID, ACTIVE_ENERGY_ID] })
    permissionsRequested = true
  }

  await syncQuantityType(BODY_MASS_ID, 'BODY_MASS', 'kg')
  await syncQuantityType(ACTIVE_ENERGY_ID, 'ACTIVE_ENERGY', 'kcal')
  await AsyncStorage.setItem(ENABLED_KEY, 'true')
}

/**
 * Quiet, best-effort sync for the app-foreground trigger (SPEC.md §4.5:
 * "Mobile syncs on app foreground... query samples since last anchor").
 * Unlike `syncHealthKit`, this never triggers the OS permission dialog —
 * it only runs once the user has explicitly granted access at least once
 * via the Settings screen's "Grant access & sync" button. Errors are
 * swallowed (best-effort background refresh); the Settings screen's manual
 * sync button is where failures should actually be surfaced to the user.
 */
export async function autoSyncHealthKitIfEnabled(): Promise<void> {
  const enabled = await AsyncStorage.getItem(ENABLED_KEY)
  if (enabled !== 'true') return
  try {
    await syncHealthKit()
  } catch {
    // best-effort — see comment above
  }
}
