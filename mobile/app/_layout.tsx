import React, { useEffect } from 'react';
import { View } from 'react-native';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, useRouter, useSegments, useRootNavigationState } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { AuthProvider, useAuth } from '@/context/AuthContext';
import { CartProvider } from '@/context/CartContext';
import { ProProvider } from '@/context/ProContext';
import { useCartSync } from '@/hooks/useCartSync';
import { useColorScheme } from '@/hooks/use-color-scheme';
import AppNavBar from '@/components/AppNavBar';

export const unstable_settings = {
  anchor: '(tabs)',
};

function CartSyncGate({ children }: { children: React.ReactNode }) {
  useCartSync();
  return <>{children}</>;
}

/** Auth redirect only after root nav is mounted to avoid "Attempted to navigate before mounting" crash. */
function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, isAuthReady } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const navigationState = useRootNavigationState();

  useEffect(() => {
    if (!isAuthReady || !navigationState?.key) return;
    const first = segments[0];
    if (user && (first === 'login' || first === 'signup' || first === 'forgot-password')) {
      router.replace('/');
    }
  }, [user, isAuthReady, segments, navigationState?.key, router]);

  return <>{children}</>;
}

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <AuthProvider>
      <AuthGuard>
      <CartProvider>
        <CartSyncGate>
        <ProProvider>
          <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
            <View style={{ flex: 1 }}>
              <AppNavBar />
              <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="index" />
              <Stack.Screen name="login" options={{ headerShown: false }} />
              <Stack.Screen name="signup" options={{ headerShown: false }} />
              <Stack.Screen name="forgot-password" options={{ headerShown: false }} />
              <Stack.Screen name="reset-password" options={{ headerShown: false }} />
              <Stack.Screen name="tutorial" options={{ headerShown: false }} />
              <Stack.Screen name="profile" options={{ headerShown: false }} />
              <Stack.Screen name="body-id" options={{ headerShown: false }} />
              <Stack.Screen name="cart" options={{ headerShown: false }} />
              <Stack.Screen name="pro" options={{ headerShown: false }} />
              <Stack.Screen name="lookbook" options={{ headerShown: false }} />
              <Stack.Screen name="settings" options={{ headerShown: false }} />
              <Stack.Screen name="help" options={{ headerShown: false }} />
              <Stack.Screen name="contact-us" options={{ headerShown: false }} />
              <Stack.Screen name="faq" options={{ headerShown: false }} />
              <Stack.Screen name="privacy" options={{ headerShown: false }} />
              <Stack.Screen name="terms" options={{ headerShown: false }} />
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
              </Stack>
            </View>
            <StatusBar style="auto" />
          </ThemeProvider>
        </ProProvider>
        </CartSyncGate>
      </CartProvider>
      </AuthGuard>
    </AuthProvider>
  );
}
