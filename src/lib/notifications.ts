import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'

import type { TodayScheduledItemsQuery } from '@/graphql/generated/graphql'

type TodayItem = TodayScheduledItemsQuery['todayScheduledItems'][number]

// SPEC.md §5: "optional local notification N minutes before scheduledAt
// (per-type default, per-item override)." No per-item override UI exists
// yet (out of scope here — matches the plan's scope, not an oversight), so
// this is just the per-type default half of that sentence.
const SESSION_REMINDER_MINUTES_BEFORE = 30

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

export async function requestNotificationPermissions(): Promise<boolean> {
  const existing = await Notifications.getPermissionsAsync()
  if (existing.granted) return true
  const requested = await Notifications.requestPermissionsAsync()
  return requested.granted
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return
  await Notifications.setNotificationChannelAsync('default', {
    name: 'TrainFuel reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
  })
}

function reminderFireDate(item: TodayItem): Date | null {
  const scheduledAt = new Date(item.scheduledAt as string)
  if (item.type === 'MEDICATION' || item.type === 'SUPPLEMENT') {
    return scheduledAt
  }
  if (item.type === 'RUN' || item.type === 'LIFT') {
    return new Date(scheduledAt.getTime() - SESSION_REMINDER_MINUTES_BEFORE * 60 * 1000)
  }
  return null
}

/**
 * Cancels every previously-scheduled local notification and reschedules
 * from scratch against the current Today list — the simplest way to
 * satisfy SPEC.md §3.2's "cancel/reschedule on each Today refetch so edited
 * items don't leave stale notifications" without tracking per-item
 * notification ids across app restarts. Cheap at this app's scale (a
 * handful of items/day).
 */
export async function scheduleTodayNotifications(items: TodayItem[]): Promise<void> {
  const granted = await requestNotificationPermissions()
  if (!granted) return
  await ensureAndroidChannel()

  await Notifications.cancelAllScheduledNotificationsAsync()

  const now = Date.now()
  for (const item of items) {
    if (item.status === 'COMPLETED' || item.status === 'SKIPPED') continue

    const fireDate = reminderFireDate(item)
    if (!fireDate || fireDate.getTime() <= now) continue

    const isReminder = item.type === 'RUN' || item.type === 'LIFT'
    await Notifications.scheduleNotificationAsync({
      content: {
        title: isReminder ? `Coming up: ${item.title}` : item.title,
        body: isReminder
          ? `Starts in ${SESSION_REMINDER_MINUTES_BEFORE} minutes${item.description ? ` — ${item.description}` : ''}`
          : (item.description ?? 'Time to log this.'),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: fireDate,
      },
    })
  }
}
