import { useMutation, useQuery } from '@apollo/client/react';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useState } from 'react';
import { FlatList, Modal, Text, TextInput, TouchableOpacity, View } from 'react-native';

import {
  CreateFoodLogEntryDocument,
  DeleteFoodLogEntryDocument,
  FoodLogEntriesDocument,
  MealSlot,
  SearchFoodsDocument,
  SearchFoodsQuery,
  TodayEnergySummaryForDiaryDocument,
} from '@/graphql/generated/graphql';

const MEALS: { value: MealSlot; label: string }[] = [
  { value: 'BREAKFAST', label: 'Breakfast' },
  { value: 'LUNCH', label: 'Lunch' },
  { value: 'DINNER', label: 'Dinner' },
  { value: 'SNACK', label: 'Snack' },
];

type SearchFood = SearchFoodsQuery['searchFoods'][number];

function per100Kcal(food: { per100: unknown }): number | null {
  const per100 = food.per100 as { kcal?: number } | null;
  return per100?.kcal ?? null;
}

// Full-screen search + optional barcode scan, then a quantity step —
// donor app (health/apps/mobile) has no barcode UI at all to reference, so
// this scan flow is new. Backend gap (see trainfuel-mobile README): there's
// no dedicated barcode lookup, so a scanned code is just used as the
// searchFoods query string — only works if that code happens to already be
// in a food's indexed name, which is unreliable but the best available
// today without an api change.
function AddFoodModal({ meal, onClose }: { meal: MealSlot; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [scanning, setScanning] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [selected, setSelected] = useState<SearchFood | null>(null);
  const [quantity, setQuantity] = useState('100');
  const { data, loading } = useQuery(SearchFoodsDocument, { variables: { query, limit: 20 }, skip: query.length < 2 });
  const [createFoodLogEntry, { loading: saving }] = useMutation(CreateFoodLogEntryDocument, {
    refetchQueries: ['FoodLogEntries', 'TodayEnergySummaryForDiary'],
  });

  if (scanning) {
    return (
      <View className="flex-1 bg-black">
        {!permission?.granted ? (
          <View className="flex-1 items-center justify-center gap-4 p-6">
            <Text className="text-center text-white">Camera access is needed to scan barcodes.</Text>
            <TouchableOpacity className="rounded-lg bg-blue-600 px-4 py-3" onPress={requestPermission}>
              <Text className="font-semibold text-white">Grant permission</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <CameraView
            style={{ flex: 1 }}
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
            onBarcodeScanned={({ data: scannedCode }) => {
              setQuery(scannedCode);
              setScanning(false);
            }}
          />
        )}
        <TouchableOpacity className="items-center bg-black py-4" onPress={() => setScanning(false)}>
          <Text className="text-white">Cancel scan</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (selected) {
    const kcal100 = per100Kcal(selected);
    const qty = parseFloat(quantity) || 0;
    return (
      <View className="flex-1 justify-end bg-black/40">
        <View className="rounded-t-2xl bg-white p-4 dark:bg-black">
          <Text className="mb-2 text-lg font-semibold text-black dark:text-white">{selected.name}</Text>
          <TextInput
            className="mb-2 rounded-lg border border-gray-300 px-4 py-3 text-black dark:border-gray-700 dark:text-white"
            keyboardType="numeric"
            placeholder="Grams"
            value={quantity}
            onChangeText={setQuantity}
          />
          {kcal100 != null ? (
            <Text className="mb-3 text-gray-500">≈ {Math.round((kcal100 * qty) / 100)} kcal</Text>
          ) : null}
          <TouchableOpacity
            className="items-center rounded-lg bg-blue-600 py-3 disabled:opacity-50"
            disabled={saving || qty <= 0}
            onPress={async () => {
              await createFoodLogEntry({
                variables: {
                  input: { foodId: selected.id, quantity: qty, unit: 'GRAM', meal },
                },
              });
              onClose();
            }}>
            <Text className="font-semibold text-white">{saving ? 'Adding…' : 'Add to Diary'}</Text>
          </TouchableOpacity>
          <TouchableOpacity className="items-center py-3" onPress={() => setSelected(null)}>
            <Text className="text-blue-600">Back to search</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-white pt-16 dark:bg-black">
      <View className="flex-row items-center gap-2 px-4">
        <TextInput
          className="flex-1 rounded-lg border border-gray-300 px-4 py-3 text-black dark:border-gray-700 dark:text-white"
          placeholder="Search foods…"
          autoFocus
          value={query}
          onChangeText={setQuery}
        />
        <TouchableOpacity className="rounded-lg bg-gray-200 px-3 py-3 dark:bg-gray-800" onPress={() => setScanning(true)}>
          <Text className="text-black dark:text-white">Scan</Text>
        </TouchableOpacity>
      </View>

      {loading ? <Text className="mt-4 px-4 text-gray-500">Searching…</Text> : null}

      <FlatList
        className="mt-2 px-4"
        data={data?.searchFoods ?? []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => {
          const kcal = per100Kcal(item);
          return (
            <TouchableOpacity className="border-b border-gray-100 py-3 dark:border-gray-900" onPress={() => setSelected(item)}>
              <Text className="text-black dark:text-white">{item.name}</Text>
              <Text className="text-xs text-gray-500">
                {item.brand ? `${item.brand} · ` : ''}
                {kcal != null ? `${Math.round(kcal)} kcal/100g` : ''}
              </Text>
            </TouchableOpacity>
          );
        }}
      />

      <TouchableOpacity className="items-center border-t border-gray-200 py-4 dark:border-gray-800" onPress={onClose}>
        <Text className="text-blue-600">Cancel</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function DiaryScreen() {
  const [addingMeal, setAddingMeal] = useState<MealSlot | null>(null);
  const { data: entriesData } = useQuery(FoodLogEntriesDocument);
  const { data: summaryData } = useQuery(TodayEnergySummaryForDiaryDocument);
  const [deleteFoodLogEntry] = useMutation(DeleteFoodLogEntryDocument, {
    refetchQueries: ['FoodLogEntries', 'TodayEnergySummaryForDiary'],
  });

  const entries = entriesData?.foodLogEntries ?? [];
  const summary = summaryData?.todayEnergySummary;

  return (
    <View className="flex-1 bg-white px-4 pt-4 dark:bg-black">
      <Text className="mb-4 text-2xl font-bold text-black dark:text-white">Diary</Text>

      {summary ? (
        <View className="mb-4 rounded-lg border border-gray-200 p-4 dark:border-gray-800">
          <Text className="text-black dark:text-white">
            {Math.round(summary.intakeKcal)} / {Math.round(summary.targetKcal)} kcal
          </Text>
          <Text className="text-xs text-gray-500">
            P {Math.round(summary.intakeProteinG)}g · C {Math.round(summary.intakeCarbsG)}g · F{' '}
            {Math.round(summary.intakeFatG)}g
          </Text>
          {summary.flooredAtBmr ? (
            <Text className="mt-1 text-xs text-amber-600">Target floored at your BMR to avoid an unsafe deficit.</Text>
          ) : null}
        </View>
      ) : null}

      <FlatList
        data={MEALS}
        keyExtractor={(m) => m.value}
        renderItem={({ item: meal }) => {
          const mealEntries = entries.filter((e) => e.meal === meal.value);
          return (
            <View className="mb-4">
              <View className="mb-1 flex-row items-center justify-between">
                <Text className="text-lg font-semibold text-black dark:text-white">{meal.label}</Text>
                <TouchableOpacity onPress={() => setAddingMeal(meal.value)}>
                  <Text className="text-blue-600">+ Add</Text>
                </TouchableOpacity>
              </View>
              {mealEntries.length === 0 ? <Text className="text-sm text-gray-500">Nothing logged.</Text> : null}
              {mealEntries.map((entry) => {
                const nutrients = entry.nutrients as { kcal?: number } | null;
                return (
                  <View key={entry.id} className="flex-row items-center justify-between border-t border-gray-100 py-2 dark:border-gray-900">
                    <View>
                      <Text className="text-black dark:text-white">{entry.food.name}</Text>
                      <Text className="text-xs text-gray-500">
                        {entry.quantity}
                        {entry.unit === 'GRAM' ? 'g' : ''} · {nutrients?.kcal != null ? `${Math.round(nutrients.kcal)} kcal` : ''}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => deleteFoodLogEntry({ variables: { id: entry.id } })}>
                      <Text className="text-red-500">Remove</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          );
        }}
      />

      <Modal visible={!!addingMeal} animationType="slide" onRequestClose={() => setAddingMeal(null)}>
        {addingMeal ? <AddFoodModal meal={addingMeal} onClose={() => setAddingMeal(null)} /> : null}
      </Modal>
    </View>
  );
}
