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
    <View className="flex-1 justify-center gap-4 bg-white px-6 dark:bg-black">
      <Text className="mb-4 text-center text-2xl font-bold text-black dark:text-white">
        TrainFuel
      </Text>

      <TextInput
        className="rounded-lg border border-gray-300 px-4 py-3 text-black dark:border-gray-700 dark:text-white"
        placeholder="Email"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        className="rounded-lg border border-gray-300 px-4 py-3 text-black dark:border-gray-700 dark:text-white"
        placeholder="Password"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />

      {error && <Text className="text-red-500">{error.message}</Text>}

      <Pressable
        className="items-center rounded-lg bg-blue-600 py-3 disabled:opacity-50"
        disabled={loading || !email || !password}
        onPress={() => mobileLogin({ variables: { email, password } })}>
        {loading ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text className="font-semibold text-white">Log in</Text>
        )}
      </Pressable>
    </View>
  );
}
