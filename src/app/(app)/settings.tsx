import { useMutation, useQuery } from '@apollo/client/react';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';

import {
  ConnectHevyDocument,
  HevyIntegrationStatusDocument,
  MyProfileDocument,
  SaveProfileDocument,
  StravaIntegrationStatusDocument,
} from '@/graphql/generated/graphql';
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
    return <Text className="text-gray-500 dark:text-gray-400">Not connected.</Text>;
  }
  return (
    <View className="gap-1">
      <Text className="text-green-600">Connected{status.status === 'ERROR' ? ' — error' : ''}</Text>
      {status.statusDetail ? <Text className="text-sm text-red-500">{status.statusDetail}</Text> : null}
      {status.lastSyncedAt ? (
        <Text className="text-xs text-gray-500">Last synced {new Date(status.lastSyncedAt).toLocaleString()}</Text>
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
    <View className="mb-6 rounded-lg border border-gray-200 p-4 dark:border-gray-800">
      <Text className="mb-3 text-lg font-semibold text-black dark:text-white">Profile</Text>

      <View className="mb-3 flex-row gap-2">
        {(['MALE', 'FEMALE'] as const).map((option) => (
          <TouchableOpacity
            key={option}
            className={`rounded-md px-3 py-2 ${sex === option ? 'bg-blue-600' : 'bg-gray-200 dark:bg-gray-800'}`}
            onPress={() => setSex(option)}>
            <Text className={sex === option ? 'text-white' : 'text-black dark:text-white'}>{option}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TextInput
        className="mb-2 rounded-lg border border-gray-300 px-4 py-3 text-black dark:border-gray-700 dark:text-white"
        placeholder="Height (cm)"
        keyboardType="numeric"
        value={heightCm}
        onChangeText={setHeightCm}
      />
      <TextInput
        className="mb-3 rounded-lg border border-gray-300 px-4 py-3 text-black dark:border-gray-700 dark:text-white"
        placeholder="Current weight (kg)"
        keyboardType="numeric"
        value={currentWeightKg}
        onChangeText={setCurrentWeightKg}
      />

      <TouchableOpacity
        className="items-center rounded-lg bg-blue-600 py-3 disabled:opacity-50"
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
        <Text className="font-semibold text-white">{saved ? 'Saved!' : 'Save'}</Text>
      </TouchableOpacity>

      {!profile ? (
        <Text className="mt-2 text-sm text-gray-500">
          No profile yet — complete onboarding on the web app first (mobile profile creation isn&apos;t built yet).
        </Text>
      ) : null}
    </View>
  );
}

function StravaSection() {
  const { data, refetch } = useQuery(StravaIntegrationStatusDocument);

  return (
    <View className="mb-6 rounded-lg border border-gray-200 p-4 dark:border-gray-800">
      <Text className="mb-3 text-lg font-semibold text-black dark:text-white">Strava</Text>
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
          <Text className="font-semibold text-white">Connect Strava</Text>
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
    <View className="mb-6 rounded-lg border border-gray-200 p-4 dark:border-gray-800">
      <Text className="mb-3 text-lg font-semibold text-black dark:text-white">Hevy</Text>
      <IntegrationStatusView status={data?.integrationStatus} />
      {!data?.integrationStatus.connected ? (
        <View className="mt-3 gap-2">
          <Text className="text-sm text-gray-500">Requires Hevy Pro — paste your personal API key.</Text>
          <TextInput
            className="rounded-lg border border-gray-300 px-4 py-3 text-black dark:border-gray-700 dark:text-white"
            placeholder="Hevy API key"
            secureTextEntry
            value={apiKey}
            onChangeText={setApiKey}
          />
          <TouchableOpacity
            className="items-center rounded-lg bg-blue-600 py-3 disabled:opacity-50"
            disabled={loading || !apiKey}
            onPress={async () => {
              await connectHevy({ variables: { apiKey } });
              setApiKey('');
              refetch();
            }}>
            <Text className="font-semibold text-white">Connect Hevy</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

export default function SettingsScreen() {
  const logOut = useAuthStore((state) => state.logOut);

  return (
    <ScrollView className="flex-1 bg-white px-4 dark:bg-black" contentContainerStyle={{ paddingTop: 16, paddingBottom: 32 }}>
      <Text className="mb-4 text-2xl font-bold text-black dark:text-white">Settings</Text>

      <ProfileSection />
      <StravaSection />
      <HevySection />

      <TouchableOpacity
        className="items-center rounded-lg border border-red-500 py-3"
        onPress={() =>
          Alert.alert('Sign out?', undefined, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Sign out', style: 'destructive', onPress: () => logOut() },
          ])
        }>
        <Text className="font-semibold text-red-500">Sign out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}
