import { useMutation, useQuery } from '@apollo/client/react';
import { isHealthDataAvailableAsync } from '@kingstinct/react-native-healthkit';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';

import {
  ConnectHevyDocument,
  HevyIntegrationStatusDocument,
  MyProfileDocument,
  SaveProfileDocument,
  StravaIntegrationStatusDocument,
} from '@/graphql/generated/graphql';
import { syncHealthKit } from '@/lib/healthkit';
import { useAuthStore } from '@/store/auth';

// Card shared by both integrations — same connected/error/disconnected
// states web's StravaIntegrationCell/HevyIntegrationCell render.
function IntegrationStatusView({
  status,
}: {
  status?: { connected: boolean; status?: string | null; statusDetail?: string | null; lastSyncedAt?: string | null } | null;
}) {
  if (!status) return null;
  if (!status.connected) {
    return <Text className="text-muted dark:text-muted-dark">Not connected.</Text>;
  }
  return (
    <View className="gap-1">
      <Text className="text-success dark:text-success-dark">Connected{status.status === 'ERROR' ? ' — error' : ''}</Text>
      {status.statusDetail ? <Text className="text-sm text-danger dark:text-danger-dark">{status.statusDetail}</Text> : null}
      {status.lastSyncedAt ? (
        <Text className="text-xs text-muted dark:text-muted-dark">Last synced {new Date(status.lastSyncedAt).toLocaleString()}</Text>
      ) : null}
    </View>
  );
}

function ProfileSection() {
  const { data } = useQuery(MyProfileDocument);
  const [saveProfile, { loading }] = useMutation(SaveProfileDocument, {
    refetchQueries: ['MyProfile'],
  });
  const [saved, setSaved] = useState(false);

  const profile = data?.myProfile;
  const [heightCm, setHeightCm] = useState('');
  const [currentWeightKg, setCurrentWeightKg] = useState('');
  const [sex, setSex] = useState<'MALE' | 'FEMALE'>('MALE');

  // Populate local field state once the query resolves (only overwrite
  // untouched defaults, not on every refetch, so mid-edit values survive
  // the refetchQueries above).
  const [hydrated, setHydrated] = useState(false);
  if (profile && !hydrated) {
    setHeightCm(String(profile.heightCm));
    setCurrentWeightKg(profile.currentWeightKg != null ? String(profile.currentWeightKg) : '');
    setSex(profile.sex);
    setHydrated(true);
  }

  return (
    <View className="mb-6 rounded-lg border border-line bg-surface p-4 dark:border-line-dark dark:bg-surface-dark">
      <Text className="mb-3 text-lg font-semibold text-ink dark:text-ink-dark">Profile</Text>

      <View className="mb-3 flex-row gap-2">
        {(['MALE', 'FEMALE'] as const).map((option) => (
          <TouchableOpacity
            key={option}
            className={`rounded-md px-3 py-2 ${sex === option ? 'bg-accent dark:bg-accent-dark' : 'bg-surface2 dark:bg-surface2-dark'}`}
            onPress={() => setSex(option)}>
            <Text className={sex === option ? 'text-onAccent dark:text-onAccent-dark' : 'text-ink dark:text-ink-dark'}>{option}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TextInput
        className="mb-2 rounded-lg border border-line px-4 py-3 text-ink dark:border-line-dark dark:text-ink-dark"
        placeholder="Height (cm)"
        keyboardType="numeric"
        value={heightCm}
        onChangeText={setHeightCm}
      />
      <TextInput
        className="mb-3 rounded-lg border border-line px-4 py-3 text-ink dark:border-line-dark dark:text-ink-dark"
        placeholder="Current weight (kg)"
        keyboardType="numeric"
        value={currentWeightKg}
        onChangeText={setCurrentWeightKg}
      />

      <TouchableOpacity
        className="items-center rounded-lg bg-accent dark:bg-accent-dark py-3 disabled:opacity-50"
        disabled={loading || !profile}
        onPress={async () => {
          if (!profile) return;
          await saveProfile({
            variables: {
              input: {
                sex,
                birthDate: profile.birthDate,
                heightCm: parseFloat(heightCm),
                currentWeightKg: currentWeightKg ? parseFloat(currentWeightKg) : null,
                timezone: profile.timezone,
              },
            },
          });
          setSaved(true);
          setTimeout(() => setSaved(false), 2000);
        }}>
        <Text className="font-semibold text-onAccent dark:text-onAccent-dark">{saved ? 'Saved!' : 'Save'}</Text>
      </TouchableOpacity>

      {!profile ? (
        <Text className="mt-2 text-sm text-muted dark:text-muted-dark">
          No profile yet — complete onboarding on the web app first (mobile profile creation isn&apos;t built yet).
        </Text>
      ) : null}
    </View>
  );
}

function StravaSection() {
  const { data, refetch } = useQuery(StravaIntegrationStatusDocument);

  return (
    <View className="mb-6 rounded-lg border border-line bg-surface p-4 dark:border-line-dark dark:bg-surface-dark">
      <Text className="mb-3 text-lg font-semibold text-ink dark:text-ink-dark">Strava</Text>
      <IntegrationStatusView status={data?.integrationStatus} />
      {!data?.integrationStatus.connected && data?.stravaConnectUrl ? (
        <TouchableOpacity
          className="mt-3 items-center rounded-lg bg-orange-600 py-3"
          onPress={async () => {
            // Strava's redirect URI is fixed to the web app's /settings page
            // (STRAVA_OAUTH_REDIRECT_URI) — there's no mobile-specific
            // callback registered. The code exchange happens there; this
            // just opens the flow in-browser and refetches status once the
            // user closes/returns, rather than trying to intercept the
            // redirect natively. See trainfuel-mobile README for the caveat.
            await WebBrowser.openBrowserAsync(data.stravaConnectUrl);
            refetch();
          }}>
          <Text className="font-semibold text-onAccent dark:text-onAccent-dark">Connect Strava</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function HevySection() {
  const { data, refetch } = useQuery(HevyIntegrationStatusDocument);
  const [apiKey, setApiKey] = useState('');
  const [connectHevy, { loading }] = useMutation(ConnectHevyDocument);

  return (
    <View className="mb-6 rounded-lg border border-line bg-surface p-4 dark:border-line-dark dark:bg-surface-dark">
      <Text className="mb-3 text-lg font-semibold text-ink dark:text-ink-dark">Hevy</Text>
      <IntegrationStatusView status={data?.integrationStatus} />
      {!data?.integrationStatus.connected ? (
        <View className="mt-3 gap-2">
          <Text className="text-sm text-muted dark:text-muted-dark">Requires Hevy Pro — paste your personal API key.</Text>
          <TextInput
            className="rounded-lg border border-line px-4 py-3 text-ink dark:border-line-dark dark:text-ink-dark"
            placeholder="Hevy API key"
            secureTextEntry
            value={apiKey}
            onChangeText={setApiKey}
          />
          <TouchableOpacity
            className="items-center rounded-lg bg-accent dark:bg-accent-dark py-3 disabled:opacity-50"
            disabled={loading || !apiKey}
            onPress={async () => {
              await connectHevy({ variables: { apiKey } });
              setApiKey('');
              refetch();
            }}>
            <Text className="font-semibold text-onAccent dark:text-onAccent-dark">Connect Hevy</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

// No server-side "integration status" exists for HealthKit the way
// Strava/Hevy have IntegrationAccount.status — sync here is purely
// device-to-server, so status is tracked locally rather than via a new
// GraphQL field. Mirrors the same connected/error visual language as
// IntegrationStatusView above without reusing it directly, since there's
// no `connected` boolean (HealthKit "availability" isn't a connect/
// disconnect toggle — see syncHealthKit's own no-op-on-unavailable note).
function HealthKitSection() {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    isHealthDataAvailableAsync().then(setAvailable);
  }, []);

  const runSync = async () => {
    setSyncing(true);
    setError(null);
    try {
      await syncHealthKit();
      setLastSyncedAt(new Date());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <View className="mb-6 rounded-lg border border-line bg-surface p-4 dark:border-line-dark dark:bg-surface-dark">
      <Text className="mb-3 text-lg font-semibold text-ink dark:text-ink-dark">HealthKit</Text>
      {available === false ? (
        <Text className="text-muted dark:text-muted-dark">
          Not available on this device (Android, or a build without the HealthKit entitlement).
        </Text>
      ) : (
        <>
          <Text className="mb-2 text-sm text-muted dark:text-muted-dark">
            Syncs body weight and active energy — read-only.
          </Text>
          {error ? <Text className="mb-2 text-sm text-danger dark:text-danger-dark">{error}</Text> : null}
          {lastSyncedAt ? (
            <Text className="mb-2 text-xs text-muted dark:text-muted-dark">Last synced {lastSyncedAt.toLocaleString()}</Text>
          ) : null}
          <TouchableOpacity
            className="items-center rounded-lg bg-accent dark:bg-accent-dark py-3 disabled:opacity-50"
            disabled={syncing || available === null}
            onPress={runSync}>
            <Text className="font-semibold text-onAccent dark:text-onAccent-dark">{syncing ? 'Syncing…' : 'Grant access & sync'}</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

export default function SettingsScreen() {
  const logOut = useAuthStore((state) => state.logOut);

  return (
    <ScrollView className="flex-1 bg-bg px-4 dark:bg-bg-dark" contentContainerStyle={{ paddingTop: 16, paddingBottom: 32 }}>
      <Text className="mb-4 text-2xl font-bold text-ink dark:text-ink-dark">Settings</Text>

      <ProfileSection />
      <StravaSection />
      <HevySection />
      <HealthKitSection />

      <TouchableOpacity
        className="items-center rounded-lg border border-danger dark:border-danger-dark py-3"
        onPress={() =>
          Alert.alert('Sign out?', undefined, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Sign out', style: 'destructive', onPress: () => logOut() },
          ])
        }>
        <Text className="font-semibold text-danger dark:text-danger-dark">Sign out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}
