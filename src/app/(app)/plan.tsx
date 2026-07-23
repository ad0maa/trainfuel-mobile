import { useMutation, useQuery } from '@apollo/client/react';
import { useState } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';

import { GenerateTrainingPlanDocument, PlanGoalType, TrainingBlocksDocument } from '@/graphql/generated/graphql';

const GOAL_OPTIONS: { value: PlanGoalType; label: string }[] = [
  { value: 'COUCH_TO_5K', label: 'Couch to 5K' },
  { value: 'FIVE_K', label: '5K' },
  { value: 'TEN_K', label: '10K' },
  { value: 'HALF_MARATHON', label: 'Half Marathon' },
];

function GeneratePlanForm({ onGenerated }: { onGenerated: () => void }) {
  const [goalType, setGoalType] = useState<PlanGoalType>('FIVE_K');
  const [currentWeeklyKm, setCurrentWeeklyKm] = useState('20');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState<string | null>(null);
  const [generateTrainingPlan, { loading }] = useMutation(GenerateTrainingPlanDocument);

  return (
    <View className="gap-3">
      <Text className="text-lg font-semibold text-ink dark:text-ink-dark">Create a training plan</Text>
      <Text className="text-sm text-muted dark:text-muted-dark">
        Not medical advice — this generates a deterministic, template-based running plan, not a personalized coaching
        recommendation.
      </Text>

      <View className="flex-row flex-wrap gap-2">
        {GOAL_OPTIONS.map((option) => (
          <TouchableOpacity
            key={option.value}
            className={`rounded-md px-3 py-2 ${goalType === option.value ? 'bg-accent dark:bg-accent-dark' : 'bg-surface2 dark:bg-surface2-dark'}`}
            onPress={() => setGoalType(option.value)}>
            <Text className={goalType === option.value ? 'text-onAccent dark:text-onAccent-dark' : 'text-ink dark:text-ink-dark'}>{option.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TextInput
        className="rounded-lg border border-line px-4 py-3 text-ink dark:border-line-dark dark:text-ink-dark"
        placeholder="Current weekly km"
        keyboardType="numeric"
        value={currentWeeklyKm}
        onChangeText={setCurrentWeeklyKm}
      />
      <TextInput
        className="rounded-lg border border-line px-4 py-3 text-ink dark:border-line-dark dark:text-ink-dark"
        placeholder="Start date (YYYY-MM-DD)"
        value={startDate}
        onChangeText={setStartDate}
      />

      {error ? <Text className="text-danger dark:text-danger-dark">{error}</Text> : null}

      <TouchableOpacity
        className="items-center rounded-lg bg-accent dark:bg-accent-dark py-3 disabled:opacity-50"
        disabled={loading}
        onPress={async () => {
          setError(null);
          try {
            await generateTrainingPlan({
              variables: {
                input: {
                  goalType,
                  currentWeeklyKm: parseFloat(currentWeeklyKm),
                  startDate: new Date(startDate).toISOString(),
                },
              },
              refetchQueries: ['TrainingBlocks'],
            });
            onGenerated();
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Failed to generate plan');
          }
        }}>
        <Text className="font-semibold text-onAccent dark:text-onAccent-dark">{loading ? 'Generating…' : 'Generate Plan'}</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function PlanScreen() {
  const { data, loading } = useQuery(TrainingBlocksDocument);
  const [showForm, setShowForm] = useState(false);

  const blocks = data?.trainingBlocks ?? [];

  return (
    <ScrollView className="flex-1 bg-bg px-4 dark:bg-bg-dark" contentContainerStyle={{ paddingTop: 16, paddingBottom: 32 }}>
      <Text className="mb-4 text-2xl font-bold text-ink dark:text-ink-dark">Plan</Text>

      {!loading && blocks.length === 0 && !showForm ? (
        <View className="items-center gap-4 py-8">
          <Text className="text-center text-muted dark:text-muted-dark">No training plan yet.</Text>
          <TouchableOpacity className="rounded-lg bg-accent dark:bg-accent-dark px-4 py-3" onPress={() => setShowForm(true)}>
            <Text className="font-semibold text-onAccent dark:text-onAccent-dark">Create Training Plan</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {showForm ? <GeneratePlanForm onGenerated={() => setShowForm(false)} /> : null}

      {blocks.map((block) => (
        <View key={block.id} className="mb-4 rounded-lg border border-line bg-surface p-4 dark:border-line-dark dark:bg-surface-dark">
          <Text className="text-lg font-semibold text-ink dark:text-ink-dark">{block.name}</Text>
          <Text className="mb-2 text-sm text-muted dark:text-muted-dark">
            {block.phase} · {new Date(block.startDate).toLocaleDateString()} – {new Date(block.endDate).toLocaleDateString()}
          </Text>
          {block.sessions.map((session) => (
            <View key={session.id} className="flex-row items-center justify-between border-t border-line py-2 dark:border-line-dark">
              <Text className="text-ink dark:text-ink-dark">{session.title}</Text>
              <Text className="text-xs text-muted dark:text-muted-dark">
                {new Date(session.scheduledAt).toLocaleDateString()} · {session.status}
              </Text>
            </View>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}
