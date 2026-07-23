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
      <Text className="text-lg font-semibold text-black dark:text-white">Create a training plan</Text>
      <Text className="text-sm text-gray-500">
        Not medical advice — this generates a deterministic, template-based running plan, not a personalized coaching
        recommendation.
      </Text>

      <View className="flex-row flex-wrap gap-2">
        {GOAL_OPTIONS.map((option) => (
          <TouchableOpacity
            key={option.value}
            className={`rounded-md px-3 py-2 ${goalType === option.value ? 'bg-blue-600' : 'bg-gray-200 dark:bg-gray-800'}`}
            onPress={() => setGoalType(option.value)}>
            <Text className={goalType === option.value ? 'text-white' : 'text-black dark:text-white'}>{option.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TextInput
        className="rounded-lg border border-gray-300 px-4 py-3 text-black dark:border-gray-700 dark:text-white"
        placeholder="Current weekly km"
        keyboardType="numeric"
        value={currentWeeklyKm}
        onChangeText={setCurrentWeeklyKm}
      />
      <TextInput
        className="rounded-lg border border-gray-300 px-4 py-3 text-black dark:border-gray-700 dark:text-white"
        placeholder="Start date (YYYY-MM-DD)"
        value={startDate}
        onChangeText={setStartDate}
      />

      {error ? <Text className="text-red-500">{error}</Text> : null}

      <TouchableOpacity
        className="items-center rounded-lg bg-blue-600 py-3 disabled:opacity-50"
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
        <Text className="font-semibold text-white">{loading ? 'Generating…' : 'Generate Plan'}</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function PlanScreen() {
  const { data, loading } = useQuery(TrainingBlocksDocument);
  const [showForm, setShowForm] = useState(false);

  const blocks = data?.trainingBlocks ?? [];

  return (
    <ScrollView className="flex-1 bg-white px-4 dark:bg-black" contentContainerStyle={{ paddingTop: 16, paddingBottom: 32 }}>
      <Text className="mb-4 text-2xl font-bold text-black dark:text-white">Plan</Text>

      {!loading && blocks.length === 0 && !showForm ? (
        <View className="items-center gap-4 py-8">
          <Text className="text-center text-gray-500">No training plan yet.</Text>
          <TouchableOpacity className="rounded-lg bg-blue-600 px-4 py-3" onPress={() => setShowForm(true)}>
            <Text className="font-semibold text-white">Create Training Plan</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {showForm ? <GeneratePlanForm onGenerated={() => setShowForm(false)} /> : null}

      {blocks.map((block) => (
        <View key={block.id} className="mb-4 rounded-lg border border-gray-200 p-4 dark:border-gray-800">
          <Text className="text-lg font-semibold text-black dark:text-white">{block.name}</Text>
          <Text className="mb-2 text-sm text-gray-500">
            {block.phase} · {new Date(block.startDate).toLocaleDateString()} – {new Date(block.endDate).toLocaleDateString()}
          </Text>
          {block.sessions.map((session) => (
            <View key={session.id} className="flex-row items-center justify-between border-t border-gray-100 py-2 dark:border-gray-900">
              <Text className="text-black dark:text-white">{session.title}</Text>
              <Text className="text-xs text-gray-500">
                {new Date(session.scheduledAt).toLocaleDateString()} · {session.status}
              </Text>
            </View>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}
