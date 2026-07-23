import { useMutation, useQuery } from '@apollo/client/react';
import { useEffect } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  CompleteScheduledItemDocument,
  SkipScheduledItemDocument,
  TodayScheduledItemsDocument,
} from '@/graphql/generated/graphql';
import { useOfflineQueueStore } from '@/lib/offlineQueue';
import { scheduleTodayNotifications } from '@/lib/notifications';
import { useAuthStore } from '@/store/auth';

// Source badge label map — mirrors web's SPEC.md §5 convention. Manual is
// the only one that will ever render until M3's Strava/M4's Hevy/M6's
// HealthKit sync actually write a Completion from mobile too.
const SOURCE_LABEL: Record<string, string> = {
  MANUAL: 'Manual',
  STRAVA: 'Strava',
  HEVY: 'Hevy',
  HEALTHKIT: 'HealthKit',
};

function ScheduledItemRow({
  item,
  queued,
  onComplete,
  onSkip,
}: {
  item: {
    id: string;
    title: string;
    status: string;
    description?: string | null;
    completion?: { source: string } | null;
  };
  queued: boolean;
  onComplete: (id: string) => void;
  onSkip: (id: string) => void;
}) {
  const isDone = item.status === 'COMPLETED';
  const isSkipped = item.status === 'SKIPPED';

  return (
    <View className="mb-3 rounded-lg border border-line bg-surface p-4 dark:border-line-dark dark:bg-surface-dark">
      <Text className="text-base font-semibold text-ink dark:text-ink-dark">{item.title}</Text>
      {item.description ? (
        <Text className="text-muted dark:text-muted-dark">{item.description}</Text>
      ) : null}

      {item.completion ? (
        <Text className="mt-1 text-xs text-success dark:text-success-dark">
          Completed · via {SOURCE_LABEL[item.completion.source] ?? item.completion.source}
        </Text>
      ) : null}

      {queued ? (
        <Text className="mt-1 text-xs text-warning dark:text-warning-dark">Queued — will sync when you&apos;re back online.</Text>
      ) : null}

      {!isDone && !isSkipped && !queued && (
        <View className="mt-3 flex-row gap-2">
          <Pressable
            className="rounded-md bg-accent dark:bg-accent-dark px-3 py-2"
            onPress={() => onComplete(item.id)}>
            <Text className="text-sm font-medium text-onAccent dark:text-onAccent-dark">Tick</Text>
          </Pressable>
          <Pressable className="rounded-md bg-surface2 px-3 py-2 dark:bg-surface2-dark" onPress={() => onSkip(item.id)}>
            <Text className="text-sm font-medium text-ink dark:text-ink-dark">Skip</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

export default function TodayScreen() {
  const logOut = useAuthStore((state) => state.logOut);
  const { data, loading, error, refetch } = useQuery(TodayScheduledItemsDocument);
  const [completeScheduledItem] = useMutation(CompleteScheduledItemDocument, {
    onCompleted: () => refetch(),
  });
  const [skipScheduledItem] = useMutation(SkipScheduledItemDocument, {
    onCompleted: () => refetch(),
  });
  useEffect(() => {
    if (data?.todayScheduledItems) void scheduleTodayNotifications(data.todayScheduledItems);
  }, [data?.todayScheduledItems]);

  const pendingQueue = useOfflineQueueStore((state) => state.pending);
  const enqueue = useOfflineQueueStore((state) => state.enqueue);
  const isQueued = (id: string) =>
    pendingQueue.some(
      (m) => (m.kind === 'completeScheduledItem' || m.kind === 'skipScheduledItem') && m.variables.id === id
    );

  // A tick/skip that fails (offline, or a transient network error) is queued
  // for later replay rather than just erroring — SPEC.md §7.2. A real
  // GraphQL/validation error would also get queued here rather than
  // surfaced immediately, which is an acceptable v1 trade-off: retrying a
  // genuinely-invalid mutation forever is harmless (it'll keep failing
  // silently in the background) and simpler than teaching the queue to
  // distinguish "offline" from "the server said no."
  const handleComplete = async (id: string) => {
    try {
      await completeScheduledItem({ variables: { id } });
    } catch {
      await enqueue('completeScheduledItem', { id });
    }
  };
  const handleSkip = async (id: string) => {
    try {
      await skipScheduledItem({ variables: { id } });
    } catch {
      await enqueue('skipScheduledItem', { id });
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-bg px-4 dark:bg-bg-dark">
      <View className="mb-4 mt-2 flex-row items-center justify-between">
        <Text className="text-2xl font-bold text-ink dark:text-ink-dark">Today</Text>
        <Pressable onPress={() => logOut()}>
          <Text className="text-accent dark:text-accent-dark">Sign out</Text>
        </Pressable>
      </View>

      {loading && <ActivityIndicator />}
      {error && <Text className="text-danger dark:text-danger-dark">{error.message}</Text>}

      <FlatList
        data={data?.todayScheduledItems ?? []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <ScheduledItemRow
            item={item}
            queued={isQueued(item.id)}
            onComplete={handleComplete}
            onSkip={handleSkip}
          />
        )}
        ListEmptyComponent={
          !loading ? (
            <Text className="mt-8 text-center text-muted dark:text-muted-dark">Nothing scheduled today.</Text>
          ) : null
        }
      />
    </SafeAreaView>
  );
}
