import { Huninn_400Regular } from '@expo-google-fonts/huninn/400Regular';
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito/800ExtraBold';
import { Nunito_900Black } from '@expo-google-fonts/nunito/900Black';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Button, Screen, Text } from '@/components/ui';
import type { EntryRoute, OnboardingStart } from '@/domain/onboarding';
import { useEntryRoute } from '@/features/session/hooks';
import { t } from '@/i18n/zh-TW';
import { env, isSupabaseConfigured } from '@/lib/env';
import { queryClient } from '@/lib/queryClient';
import { colors, fonts } from '@/theme/tokens';

void SplashScreen.preventAutoHideAsync();

function entryHref(route: EntryRoute, start: OnboardingStart): Href {
  if (route === 'auth') return '/sign-in';
  if (route === 'tabs') return '/';
  // 路由名稱與 OnboardingStart 一一對應（profile／intro／avatar）
  return `/${start}` as Href;
}

export default function RootLayout() {
  // 中文用系統字；粉圓（對話泡泡，約 4.5 MB）與 Nunito（數字）載入前保留啟動畫面，
  // 載入失敗就退回系統字體（不擋使用）
  const [fontsLoaded, fontError] = useFonts({
    [fonts.rounded]: Huninn_400Regular,
    [fonts.num]: Nunito_800ExtraBold,
    [fonts.numBlack]: Nunito_900Black,
  });
  const ready = fontsLoaded || fontError !== null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="dark" />
          {!ready ? null : env.demoMode || isSupabaseConfigured ? <AuthGate /> : <ConfigMissing />}
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** 依登入與開場進度，只開放對應的路由群組（PRD §6 進入判斷） */
function AuthGate() {
  const { route, start, isLoading, error } = useEntryRoute();

  useEffect(() => {
    if (!isLoading) void SplashScreen.hideAsync();
  }, [isLoading]);

  if (isLoading || !route) {
    if (error) return <LoadError message={error.message} />;
    return null; // 保留啟動畫面
  }

  // 被擋下的路由一律導到目前該去的入口頁（群組本身沒有 index，不能用預設的 anchor）
  const entry = entryHref(route, start);

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={route === 'tabs'} redirectTo={entry}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="repay" options={{ presentation: 'modal' }} />
        <Stack.Screen name="task/[id]/index" />
        <Stack.Screen name="watch/[taskId]" />
        <Stack.Screen name="task/[id]/proof" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="workout" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen
          name="walk"
          options={{ presentation: 'fullScreenModal', gestureEnabled: false }}
        />
        <Stack.Screen name="meal/camera" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="meal/[id]/index" />
        <Stack.Screen name="meal/[id]/reaction" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="friends" options={{ presentation: 'modal' }} />
        <Stack.Screen name="inbox" options={{ presentation: 'modal' }} />
        <Stack.Screen name="event/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="event/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="level-up" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="character" options={{ presentation: 'modal' }} />
      </Stack.Protected>
      <Stack.Protected guard={route === 'onboarding'} redirectTo={entry}>
        <Stack.Screen name="(onboarding)" />
      </Stack.Protected>
      <Stack.Protected guard={route === 'auth'} redirectTo={entry}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}

function LoadError({ message }: { message: string }) {
  return (
    <Screen edges={['top', 'bottom']}>
      <Text variant="title2" accessibilityRole="header">
        {t.common.errorTitle}
      </Text>
      <Text color="textMuted">{message}</Text>
      <Button label={t.common.retry} onPress={() => void queryClient.resetQueries()} />
    </Screen>
  );
}

function ConfigMissing() {
  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);
  return (
    <Screen edges={['top', 'bottom']}>
      <Text variant="title2" accessibilityRole="header">
        {t.appName}
      </Text>
      <Text color="textMuted">{t.common.configMissing}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
