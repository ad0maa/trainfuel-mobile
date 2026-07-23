import { ApolloProvider } from '@apollo/client/react';
import { IBMPlexMono_400Regular, IBMPlexMono_600SemiBold } from '@expo-google-fonts/ibm-plex-mono';
import { IBMPlexSans_400Regular, IBMPlexSans_600SemiBold } from '@expo-google-fonts/ibm-plex-sans';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, router, Slot, ThemeProvider, useSegments } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { ActivityIndicator, AppState, useColorScheme, View } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { apolloClient } from '@/lib/apolloClient';
import { autoSyncHealthKitIfEnabled } from '@/lib/healthkit';
import { initOfflineQueue } from '@/lib/offlineQueue';
import { useAuthStore } from '@/store/auth';

import '../global.css';

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();

// Runs the redirect once the stored token has loaded: unauthenticated users
// are bounced to /login, and a logged-in user landing on /login is bounced
// to the (protected) index screen. Segments-based rather than a guard
// component per screen, so new screens under app/ are protected by default
// without each one remembering to opt in.
function AuthGate() {
  const segments = useSegments();
  const { isLoading, isAuthenticated, loadStoredToken } = useAuthStore();

  useEffect(() => {
    loadStoredToken();
  }, [loadStoredToken]);

  useEffect(() => {
    if (isLoading) return;
    const onLoginScreen = segments[0] === 'login';
    if (!isAuthenticated && !onLoginScreen) {
      router.replace('/login');
    } else if (isAuthenticated && onLoginScreen) {
      router.replace('/');
    }
  }, [isLoading, isAuthenticated, segments]);

  useEffect(() => {
    if (!isAuthenticated) return;
    initOfflineQueue();
    void autoSyncHealthKitIfEnabled();

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void autoSyncHealthKitIfEnabled();
    });
    return () => subscription.remove();
  }, [isAuthenticated]);

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator />
      </View>
    );
  }

  return <Slot />;
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  // Cyan Steel design system (docs/design-system): IBM Plex Sans/Mono,
  // registered under the exact family names tailwind.config.js's
  // fontFamily.sans/mono (+ the semibold variants headings use) expect.
  // Native splash stays up (preventAutoHideAsync, above) until these are
  // ready — AnimatedSplashOverlay is what calls hideAsync, so it's simplest
  // to just not mount anything until fonts have loaded.
  const [fontsLoaded] = useFonts({
    IBMPlexSans: IBMPlexSans_400Regular,
    'IBMPlexSans-SemiBold': IBMPlexSans_600SemiBold,
    IBMPlexMono: IBMPlexMono_400Regular,
    'IBMPlexMono-SemiBold': IBMPlexMono_600SemiBold,
  });

  if (!fontsLoaded) return null;

  return (
    <ApolloProvider client={apolloClient}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <AnimatedSplashOverlay />
          <AuthGate />
        </ThemeProvider>
      </QueryClientProvider>
    </ApolloProvider>
  );
}
