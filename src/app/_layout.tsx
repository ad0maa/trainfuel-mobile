import { ApolloProvider } from '@apollo/client/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, router, Slot, ThemeProvider, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { ActivityIndicator, useColorScheme, View } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { apolloClient } from '@/lib/apolloClient';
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
