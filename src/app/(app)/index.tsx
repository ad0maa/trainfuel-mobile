import { useMutation, useQuery } from '@apollo/client/react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  CompleteScheduledItemDocument,
  SkipScheduledItemDocument,
  TodayScheduledItemsDocument,
} from '@/graphql/generated/graphql';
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
  onComplete: (id: string) => void;
  onSkip: (id: string) => void;
}) {
  const isDone = item.status === 'COMPLETED';
  const isSkipped = item.status === 'SKIPPED';

  return (
    <View className="mb-3 rounded-lg border border-gray-200 p-4 dark:border-gray-800">
      <Text className="text-base font-semibold text-black dark:text-white">{item.title}</Text>
      {item.description ? (
        <Text className="text-gray-500 dark:text-gray-400">{item.description}</Text>
      ) : null}

      {item.completion ? (
        <Text className="mt-1 text-xs text-green-600">
          Completed · via {SOURCE_LABEL[item.completion.source] ?? item.completion.source}
        </Text>
      ) : null}

      {!isDone && !isSkipped && (
        <View className="mt-3 flex-row gap-2">
          <Pressable
            className="rounded-md bg-blue-600 px-3 py-2"
            onPress={() => onComplete(item.id)}>
            <Text className="text-sm font-medium text-white">Tick</Text>
          </Pressable>
          <Pressable className="rounded-md bg-gray-200 px-3 py-2 dark:bg-gray-800" onPress={() => onSkip(item.id)}>
            <Text className="text-sm font-medium text-black dark:text-white">Skip</Text>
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

  return (
    <SafeAreaView className="flex-1 bg-white px-4 dark:bg-black">
      <View className="mb-4 mt-2 flex-row items-center justify-between">
        <Text className="text-2xl font-bold text-black dark:text-white">Today</Text>
        <Pressable onPress={() => logOut()}>
          <Text className="text-blue-600">Sign out</Text>
        </Pressable>
      </View>

      {loading && <ActivityIndicator />}
      {error && <Text className="text-red-500">{error.message}</Text>}

      <FlatList
        data={data?.todayScheduledItems ?? []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <ScheduledItemRow
            item={item}
            onComplete={(id) => completeScheduledItem({ variables: { id } })}
            onSkip={(id) => skipScheduledItem({ variables: { id } })}
          />
        )}
        ListEmptyComponent={
          !loading ? (
            <Text className="mt-8 text-center text-gray-500">Nothing scheduled today.</Text>
          ) : null
        }
      />
    </SafeAreaView>
  );
}
