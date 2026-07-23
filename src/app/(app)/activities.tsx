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
    <ScrollView className="flex-1 bg-bg px-4 dark:bg-bg-dark" contentContainerStyle={{ paddingTop: 16, paddingBottom: 32 }}>
      <Text className="mb-4 text-2xl font-bold text-ink dark:text-ink-dark">Activities</Text>

      {unmatched.length > 0 ? (
        <View className="mb-6">
          <Text className="mb-2 text-lg font-semibold text-ink dark:text-ink-dark">Unmatched</Text>
          {unmatched.map((activity) => (
            <TouchableOpacity
              key={activity.id}
              className="mb-2 flex-row items-center justify-between rounded-lg border border-warning p-3 dark:border-warning-dark"
              onPress={() => setLinkingActivityId(activity.id)}>
              <View>
                <Text className="text-ink dark:text-ink-dark">{activity.activityType}</Text>
                <Text className="text-xs text-muted dark:text-muted-dark">
                  {new Date(activity.startedAt).toLocaleDateString()}
                  {formatDistance(activity.distanceM) ? ` · ${formatDistance(activity.distanceM)}` : ''}
                  {formatDuration(activity.durationSec) ? ` · ${formatDuration(activity.durationSec)}` : ''}
                </Text>
              </View>
              <Text className="text-accent dark:text-accent-dark">Link</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      <Text className="mb-2 text-lg font-semibold text-ink dark:text-ink-dark">History</Text>
      {!completedLoading && completed.length === 0 ? (
        <Text className="text-muted dark:text-muted-dark">
          No completed activities in the last 30 days. Connect Strava or Hevy in Settings to sync automatically.
        </Text>
      ) : null}
      {completed.map((item) => (
        <View key={item.id} className="mb-2 rounded-lg border border-line bg-surface p-3 dark:border-line-dark dark:bg-surface-dark">
          <Text className="text-ink dark:text-ink-dark">{item.title}</Text>
          <Text className="text-xs text-muted dark:text-muted-dark">
            {new Date(item.scheduledAt).toLocaleDateString()} · via {item.completion?.source ?? 'Manual'}
          </Text>
        </View>
      ))}

      <Modal visible={!!linkingActivityId} animationType="slide" transparent onRequestClose={() => setLinkingActivityId(null)}>
        <View className="flex-1 justify-end bg-black/40">
          <View className="rounded-t-2xl bg-surface p-4 dark:bg-surface-dark" style={{ maxHeight: '70%' }}>
            <Text className="mb-3 text-lg font-semibold text-ink dark:text-ink-dark">Link to a planned session</Text>
            <ScrollView>
              {linkTargets.length === 0 ? (
                <Text className="text-muted dark:text-muted-dark">No upcoming planned sessions to link to.</Text>
              ) : (
                linkTargets.map((target) => (
                  <TouchableOpacity
                    key={target.id}
                    className="border-b border-line py-3 dark:border-line-dark"
                    onPress={async () => {
                      if (!linkingActivityId) return;
                      await linkExternalActivity({
                        variables: { externalActivityId: linkingActivityId, scheduledItemId: target.id },
                      });
                      setLinkingActivityId(null);
                      refetchUnmatched();
                    }}>
                    <Text className="text-ink dark:text-ink-dark">{target.title}</Text>
                    <Text className="text-xs text-muted dark:text-muted-dark">{new Date(target.scheduledAt).toLocaleDateString()}</Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
            <TouchableOpacity className="mt-3 items-center py-2" onPress={() => setLinkingActivityId(null)}>
              <Text className="text-accent dark:text-accent-dark">Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}
