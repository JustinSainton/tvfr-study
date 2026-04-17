import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useFonts, Archivo_500Medium, Archivo_700Bold } from '@expo-google-fonts/archivo';
import { Geist_400Regular, Geist_500Medium, Geist_600SemiBold } from '@expo-google-fonts/geist';
import { GeistMono_400Regular, GeistMono_500Medium } from '@expo-google-fonts/geist-mono';
import * as SplashScreen from 'expo-splash-screen';

import { useApp } from '@/lib/store';
import { bootPersonalization } from '@/lib/flashcards';
import { getSetting } from '@/lib/db';
import { maybeCheckOnLaunch } from '@/lib/protocol-updates';
import { FloatingTimer } from '@/components/FloatingTimer';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const boot = useApp((s) => s.boot);
  const ready = useApp((s) => s.ready);
  const [initialRoute, setInitialRoute] = React.useState<string | null>(null);

  const [fontsLoaded] = useFonts({
    Archivo_500Medium,
    Archivo_700Bold,
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    GeistMono_400Regular,
    GeistMono_500Medium,
  });

  useEffect(() => {
    boot();
    void bootPersonalization();
    void maybeCheckOnLaunch();
    try {
      const onboarded = getSetting('onboarding_completed') === 'true';
      setInitialRoute(onboarded ? 'index' : 'onboarding');
    } catch {
      setInitialRoute('index');
    }
  }, [boot]);

  useEffect(() => {
    if (fontsLoaded && ready) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, ready]);

  if (!fontsLoaded || !ready || !initialRoute) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style="light" />
      <Stack
        initialRouteName={initialRoute}
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.textPrimary,
          headerTitleStyle: { fontFamily: 'Archivo_500Medium' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bg },
          headerBackButtonDisplayMode: 'minimal',
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="topic/[id]" options={{ title: '', headerTransparent: true }} />
        <Stack.Screen name="timer/[id]" options={{ presentation: 'modal', headerShown: false }} />
        <Stack.Screen name="quiz/[id]" options={{ presentation: 'modal', headerShown: false }} />
        <Stack.Screen name="scenario/[id]" options={{ presentation: 'modal', headerShown: false }} />
        <Stack.Screen name="pdf/[id]" options={{ presentation: 'modal', headerShown: false }} />
        <Stack.Screen name="stats" options={{ title: 'Stats' }} />
        <Stack.Screen name="search" options={{ title: 'Search', headerLargeTitle: true }} />
      </Stack>
      <FloatingTimer />
    </GestureHandlerRootView>
  );
}
