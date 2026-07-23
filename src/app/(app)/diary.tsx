import { useLazyQuery, useMutation, useQuery } from '@apollo/client/react';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Text, TextInput, TouchableOpacity, View } from 'react-native';

import {
  CreateFoodLogEntryDocument,
  CreateFoodLogEntryMutationVariables,
  DeleteFoodLogEntryDocument,
  FoodByBarcodeDocument,
  FoodLogEntriesDocument,
  LogUnit,
  MealSlot,
  SearchFoodsDocument,
  SearchFoodsQuery,
  TodayEnergySummaryForDiaryDocument,
} from '@/graphql/generated/graphql';
import { useOfflineQueueStore } from '@/lib/offlineQueue';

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
// this scan flow is new.
function AddFoodModal({ meal, onClose }: { meal: MealSlot; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [scanning, setScanning] = useState(false);
  const [lookingUpBarcode, setLookingUpBarcode] = useState(false);
  const [barcodeNotFound, setBarcodeNotFound] = useState<string | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [selected, setSelected] = useState<SearchFood | null>(null);
  const [quantity, setQuantity] = useState('100');
  // Blank query returns the user's recent/frequent foods (90-day
  // frequency-weighted, already implemented server-side in
  // trainfuel-cedar's searchFoods resolver) — fire on modal open too, only
  // skipping a single stray keystroke.
  const { data, loading } = useQuery(SearchFoodsDocument, { variables: { query, limit: 20 }, skip: query.length === 1 });
  const showingRecent = query.length === 0;
  const [createFoodLogEntry, { loading: saving }] = useMutation(CreateFoodLogEntryDocument, {
    refetchQueries: ['FoodLogEntries', 'TodayEnergySummaryForDiary'],
  });
  const [lookupBarcode] = useLazyQuery(FoodByBarcodeDocument);

  // A scanned barcode now goes through a real lookup (trainfuel-cedar's
  // foodByBarcode: local DB, then a live Open Food Facts fallback) instead
  // of the old hack of feeding the scanned code into searchFoods as text.
  // A miss (barcode unknown to both) falls back to manual search/entry —
  // it's surfaced, not silently swallowed.
  const handleBarcodeScanned = async (scannedCode: string) => {
    setScanning(false);
    setLookingUpBarcode(true);
    setBarcodeNotFound(null);
    try {
      const { data: result } = await lookupBarcode({ variables: { barcode: scannedCode } });
      if (result?.foodByBarcode) {
        setSelected(result.foodByBarcode);
      } else {
        setBarcodeNotFound(scannedCode);
      }
    } finally {
      setLookingUpBarcode(false);
    }
  };

  if (lookingUpBarcode) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-bg dark:bg-bg-dark">
        <ActivityIndicator />
        <Text className="text-muted dark:text-muted-dark">Looking up barcode…</Text>
      </View>
    );
  }

  if (scanning) {
    return (
      <View className="flex-1 bg-black">
        {!permission?.granted ? (
          <View className="flex-1 items-center justify-center gap-4 p-6">
            <Text className="text-center text-onAccent dark:text-onAccent-dark">Camera access is needed to scan barcodes.</Text>
            <TouchableOpacity className="rounded-lg bg-accent dark:bg-accent-dark px-4 py-3" onPress={requestPermission}>
              <Text className="font-semibold text-onAccent dark:text-onAccent-dark">Grant permission</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <CameraView
            style={{ flex: 1 }}
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
            onBarcodeScanned={({ data: scannedCode }) => {
              void handleBarcodeScanned(scannedCode);
            }}
          />
        )}
        <TouchableOpacity className="items-center bg-black py-4" onPress={() => setScanning(false)}>
          <Text className="text-onAccent dark:text-onAccent-dark">Cancel scan</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (selected) {
    const kcal100 = per100Kcal(selected);
    const qty = parseFloat(quantity) || 0;
    return (
      <View className="flex-1 justify-end bg-black/40">
        <View className="rounded-t-2xl bg-surface p-4 dark:bg-surface-dark">
          <Text className="mb-2 text-lg font-semibold text-ink dark:text-ink-dark">{selected.name}</Text>
          <TextInput
            className="mb-2 rounded-lg border border-line px-4 py-3 text-ink dark:border-line-dark dark:text-ink-dark"
            keyboardType="numeric"
            placeholder="Grams"
            value={quantity}
            onChangeText={setQuantity}
          />
          {kcal100 != null ? (
            <Text className="mb-3 text-muted dark:text-muted-dark">≈ {Math.round((kcal100 * qty) / 100)} kcal</Text>
          ) : null}
          <TouchableOpacity
            className="items-center rounded-lg bg-accent dark:bg-accent-dark py-3 disabled:opacity-50"
            disabled={saving || qty <= 0}
            onPress={async () => {
              const variables: CreateFoodLogEntryMutationVariables = {
                input: { foodId: selected.id, quantity: qty, unit: 'GRAM' as LogUnit, meal },
              };
              try {
                await createFoodLogEntry({ variables });
              } catch {
                // Offline/network failure — queue for replay (SPEC.md §7.2)
                // instead of losing the log entry.
                await useOfflineQueueStore.getState().enqueue('createFoodLogEntry', variables);
              }
              onClose();
            }}>
            <Text className="font-semibold text-onAccent dark:text-onAccent-dark">{saving ? 'Adding…' : 'Add to Diary'}</Text>
          </TouchableOpacity>
          <TouchableOpacity className="items-center py-3" onPress={() => setSelected(null)}>
            <Text className="text-accent dark:text-accent-dark">Back to search</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-bg pt-16 dark:bg-bg-dark">
      <View className="flex-row items-center gap-2 px-4">
        <TextInput
          className="flex-1 rounded-lg border border-line px-4 py-3 text-ink dark:border-line-dark dark:text-ink-dark"
          placeholder="Search foods…"
          autoFocus
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            setBarcodeNotFound(null);
          }}
        />
        <TouchableOpacity
          className="rounded-lg bg-surface2 px-3 py-3 dark:bg-surface2-dark"
          onPress={() => {
            setBarcodeNotFound(null);
            setScanning(true);
          }}>
          <Text className="text-ink dark:text-ink-dark">Scan</Text>
        </TouchableOpacity>
      </View>

      {barcodeNotFound ? (
        <Text className="mt-4 px-4 text-sm text-warning dark:text-warning-dark">
          No product found for barcode {barcodeNotFound} — try searching by name below.
        </Text>
      ) : null}

      {loading ? <Text className="mt-4 px-4 text-muted dark:text-muted-dark">{showingRecent ? 'Loading recent foods…' : 'Searching…'}</Text> : null}

      {!loading && showingRecent && (data?.searchFoods.length ?? 0) > 0 ? (
        <Text className="mt-4 px-4 text-xs font-semibold uppercase text-muted dark:text-muted-dark">Recent</Text>
      ) : null}

      <FlatList
        className="mt-2 px-4"
        data={data?.searchFoods ?? []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => {
          const kcal = per100Kcal(item);
          return (
            <TouchableOpacity className="border-b border-line py-3 dark:border-line-dark" onPress={() => setSelected(item)}>
              <Text className="text-ink dark:text-ink-dark">{item.name}</Text>
              <Text className="text-xs text-muted dark:text-muted-dark">
                {item.brand ? `${item.brand} · ` : ''}
                {kcal != null ? `${Math.round(kcal)} kcal/100g` : ''}
              </Text>
            </TouchableOpacity>
          );
        }}
      />

      <TouchableOpacity className="items-center border-t border-line py-4 dark:border-line-dark" onPress={onClose}>
        <Text className="text-accent dark:text-accent-dark">Cancel</Text>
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
    <View className="flex-1 bg-bg px-4 pt-4 dark:bg-bg-dark">
      <Text className="mb-4 text-2xl font-bold text-ink dark:text-ink-dark">Diary</Text>

      {summary ? (
        <View className="mb-4 rounded-lg border border-line bg-surface p-4 dark:border-line-dark dark:bg-surface-dark">
          <Text className="text-ink dark:text-ink-dark">
            {Math.round(summary.intakeKcal)} / {Math.round(summary.targetKcal)} kcal
          </Text>
          <Text className="text-xs text-muted dark:text-muted-dark">
            P {Math.round(summary.intakeProteinG)}g · C {Math.round(summary.intakeCarbsG)}g · F{' '}
            {Math.round(summary.intakeFatG)}g
          </Text>
          {summary.flooredAtBmr ? (
            <Text className="mt-1 text-xs text-warning dark:text-warning-dark">Target floored at your BMR to avoid an unsafe deficit.</Text>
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
                <Text className="text-lg font-semibold text-ink dark:text-ink-dark">{meal.label}</Text>
                <TouchableOpacity onPress={() => setAddingMeal(meal.value)}>
                  <Text className="text-accent dark:text-accent-dark">+ Add</Text>
                </TouchableOpacity>
              </View>
              {mealEntries.length === 0 ? <Text className="text-sm text-muted dark:text-muted-dark">Nothing logged.</Text> : null}
              {mealEntries.map((entry) => {
                const nutrients = entry.nutrients as { kcal?: number } | null;
                return (
                  <View key={entry.id} className="flex-row items-center justify-between border-t border-line py-2 dark:border-line-dark">
                    <View>
                      <Text className="text-ink dark:text-ink-dark">{entry.food.name}</Text>
                      <Text className="text-xs text-muted dark:text-muted-dark">
                        {entry.quantity}
                        {entry.unit === 'GRAM' ? 'g' : ''} · {nutrients?.kcal != null ? `${Math.round(nutrients.kcal)} kcal` : ''}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => deleteFoodLogEntry({ variables: { id: entry.id } })}>
                      <Text className="text-danger dark:text-danger-dark">Remove</Text>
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
