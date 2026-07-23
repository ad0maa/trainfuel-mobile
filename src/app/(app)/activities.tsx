import { useMutation, useQuery } from '@apollo/client/react';
import { useState } from 'react';
import { Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';

import { CompletedActivitiesDocument, LinkExternalActivityDocument, UnmatchedExternalActivitiesDocument } from '@/graphql/generated/graphql';

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function formatDuration(sec?: number | null) {
  if (!sec) return null;
  const min = Math.round(sec / 60);
  return `${min} min`;
}

function formatDistance(m?: number | null) {
  if (!m) return null;
  return `${(m / 1000).toFixed(2)} km`;
}

export default function ActivitiesScreen() {
  const [linkingActivityId, setLinkingActivityId] = useState<string | null>(null);

  // Computed once per mount via useState's lazy initializer — the
  // React Compiler's purity rule doesn't allow Date.now() directly in the
  // render body (or even a useMemo factory), but a useState initializer is
  // the sanctioned place for a one-time impure/expensive computation.
  const [{ pastFrom, now, futureTo }] = useState(() => {
    const nowMs = Date.now()
    return {
      pastFrom: new Date(nowMs - THIRTY_DAYS_MS).toISOString(),
      now: new Date(nowMs).toISOString(),
      futureTo: new Date(nowMs + THIRTY_DAYS_MS).toISOString(),
    }
  })

  const { data: completedData, loading: completedLoading } = useQuery(CompletedActivitiesDocument, {
    variables: { from: pastFrom, to: now },
  });
  const { data: unmatchedData, refetch: refetchUnmatched } = useQuery(UnmatchedExternalActivitiesDocument);
  const { data: linkTargetsData } = useQuery(CompletedActivitiesDocument, {
    variables: { from: now, to: futureTo },
    skip: !linkingActivityId,
  });
  const [linkExternalActivity] = useMutation(LinkExternalActivityDocument);

  const completed = (completedData?.scheduledItems ?? []).filter((item) => item.status === 'COMPLETED');
  const unmatched = unmatchedData?.unmatchedExternalActivities ?? [];
  // Only PLANNED items can be linked — a completed/skipped item already has
  // (or explicitly lacks) a completion, same "never overwrite" rule as the
  // web app's matching engine.
  const linkTargets = (linkTargetsData?.scheduledItems ?? []).filter((item) => item.status === 'PLANNED');

  return (
    <ScrollView className="flex-1 bg-white px-4 dark:bg-black" contentContainerStyle={{ paddingTop: 16, paddingBottom: 32 }}>
      <Text className="mb-4 text-2xl font-bold text-black dark:text-white">Activities</Text>

      {unmatched.length > 0 ? (
        <View className="mb-6">
          <Text className="mb-2 text-lg font-semibold text-black dark:text-white">Unmatched</Text>
          {unmatched.map((activity) => (
            <TouchableOpacity
              key={activity.id}
              className="mb-2 flex-row items-center justify-between rounded-lg border border-amber-400 p-3"
              onPress={() => setLinkingActivityId(activity.id)}>
              <View>
                <Text className="text-black dark:text-white">{activity.activityType}</Text>
                <Text className="text-xs text-gray-500">
                  {new Date(activity.startedAt).toLocaleDateString()}
                  {formatDistance(activity.distanceM) ? ` · ${formatDistance(activity.distanceM)}` : ''}
                  {formatDuration(activity.durationSec) ? ` · ${formatDuration(activity.durationSec)}` : ''}
                </Text>
              </View>
              <Text className="text-blue-600">Link</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      <Text className="mb-2 text-lg font-semibold text-black dark:text-white">History</Text>
      {!completedLoading && completed.length === 0 ? (
        <Text className="text-gray-500">
          No completed activities in the last 30 days. Connect Strava or Hevy in Settings to sync automatically.
        </Text>
      ) : null}
      {completed.map((item) => (
        <View key={item.id} className="mb-2 rounded-lg border border-gray-200 p-3 dark:border-gray-800">
          <Text className="text-black dark:text-white">{item.title}</Text>
          <Text className="text-xs text-gray-500">
            {new Date(item.scheduledAt).toLocaleDateString()} · via {item.completion?.source ?? 'Manual'}
          </Text>
        </View>
      ))}

      <Modal visible={!!linkingActivityId} animationType="slide" transparent onRequestClose={() => setLinkingActivityId(null)}>
        <View className="flex-1 justify-end bg-black/40">
          <View className="rounded-t-2xl bg-white p-4 dark:bg-black" style={{ maxHeight: '70%' }}>
            <Text className="mb-3 text-lg font-semibold text-black dark:text-white">Link to a planned session</Text>
            <ScrollView>
              {linkTargets.length === 0 ? (
                <Text className="text-gray-500">No upcoming planned sessions to link to.</Text>
              ) : (
                linkTargets.map((target) => (
                  <TouchableOpacity
                    key={target.id}
                    className="border-b border-gray-100 py-3 dark:border-gray-900"
                    onPress={async () => {
                      if (!linkingActivityId) return;
                      await linkExternalActivity({
                        variables: { externalActivityId: linkingActivityId, scheduledItemId: target.id },
                      });
                      setLinkingActivityId(null);
                      refetchUnmatched();
                    }}>
                    <Text className="text-black dark:text-white">{target.title}</Text>
                    <Text className="text-xs text-gray-500">{new Date(target.scheduledAt).toLocaleDateString()}</Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
            <TouchableOpacity className="mt-3 items-center py-2" onPress={() => setLinkingActivityId(null)}>
              <Text className="text-blue-600">Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}
