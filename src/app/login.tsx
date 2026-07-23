import { useMutation } from '@apollo/client/react';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { MobileLoginDocument } from '@/graphql/generated/graphql';
import { useAuthStore } from '@/store/auth';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const logIn = useAuthStore((state) => state.logIn);

  const [mobileLogin, { loading, error }] = useMutation(MobileLoginDocument, {
    onCompleted: (data) => {
      logIn(data.mobileLogin.token, {
        userId: data.mobileLogin.userId,
        email: data.mobileLogin.email,
      });
    },
  });

  return (
    <View className="flex-1 justify-center gap-4 bg-bg px-6 dark:bg-bg-dark">
      <Text className="mb-4 text-center text-2xl font-bold text-ink dark:text-ink-dark">
        TrainFuel
      </Text>

      <TextInput
        className="rounded-lg border border-line px-4 py-3 text-ink dark:border-line-dark dark:text-ink-dark"
        placeholder="Email"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        className="rounded-lg border border-line px-4 py-3 text-ink dark:border-line-dark dark:text-ink-dark"
        placeholder="Password"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />

      {error && <Text className="text-danger dark:text-danger-dark">{error.message}</Text>}

      <Pressable
        className="items-center rounded-lg bg-accent dark:bg-accent-dark py-3 disabled:opacity-50"
        disabled={loading || !email || !password}
        onPress={() => mobileLogin({ variables: { email, password } })}>
        {loading ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text className="font-semibold text-onAccent dark:text-onAccent-dark">Log in</Text>
        )}
      </Pressable>
    </View>
  );
}
