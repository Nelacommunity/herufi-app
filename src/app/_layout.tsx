import { useEffect } from 'react';
import { Platform } from 'react-native';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider as NavThemeProvider } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { I18nProvider, useI18n } from '@/i18n';
import { ThemeProvider, useTheme } from '@/theme';
import { ToastProvider } from '@/providers/toast';
import { StoreProvider } from '@/providers/store';

/** Tapping a push notification opens the screen it is about (product, group or rewards). */
function useNotificationTaps() {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const open = (r: Notifications.NotificationResponse | null) => {
      const url = r?.notification.request.content.data?.url;
      if (typeof url === 'string' && url.startsWith('/')) router.push(url as never);
    };
    open(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, []);
}

function Navigator() {
  const { colors, dark } = useTheme();
  const { t, a } = useI18n();
  useNotificationTaps();
  const base = dark ? DarkTheme : DefaultTheme;
  return (
    <NavThemeProvider value={{ ...base, colors: { ...base.colors, background: colors.background, card: colors.background, text: colors.foreground, border: colors.border, primary: colors.foreground } }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShadowVisible: false, headerTintColor: colors.foreground, headerStyle: { backgroundColor: colors.background }, headerBackButtonDisplayMode: 'minimal', contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="welcome" options={{ headerShown: false, gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="complete-profile" options={{ headerShown: false, gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="product/[slug]" options={{ title: '', headerTransparent: true }} />
        <Stack.Screen name="category/[slug]" options={{ title: '' }} />
        <Stack.Screen name="search" options={{ presentation: 'modal', headerShown: false }} />
        <Stack.Screen name="checkout/index" options={{ title: t.checkout.title }} />
        <Stack.Screen name="checkout/success" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="auth/sign-in" options={{ presentation: 'modal', title: '' }} />
        <Stack.Screen name="auth/sign-up" options={{ presentation: 'modal', title: '' }} />
        <Stack.Screen name="auth/forgot" options={{ presentation: 'modal', title: '' }} />
        <Stack.Screen name="auth/reset" options={{ title: t.auth.resetTitle }} />
        <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
        <Stack.Screen name="account/orders" options={{ title: a.menu.orders }} />
        <Stack.Screen name="account/order/[number]" options={{ title: '' }} />
        <Stack.Screen name="account/addresses" options={{ title: a.menu.addresses }} />
        <Stack.Screen name="account/payments" options={{ title: a.menu.payments }} />
        <Stack.Screen name="account/viewed" options={{ title: a.menu.viewed }} />
        <Stack.Screen name="account/profile" options={{ title: a.menu.profile }} />
        <Stack.Screen name="account/settings" options={{ title: a.menu.settings }} />
        <Stack.Screen name="account/rewards" options={{ title: a.rewards.menu }} />
        <Stack.Screen name="account/quotations" options={{ title: a.x.docs.quotations }} />
        <Stack.Screen name="account/saved-bags" options={{ title: a.x.bags.title }} />
        <Stack.Screen name="account/invite" options={{ title: a.x.invite.title }} />
        <Stack.Screen name="used" options={{ title: a.x.used.title }} />
        <Stack.Screen name="notifications" options={{ title: a.notifications.title }} />
        <Stack.Screen name="group/[code]" options={{ title: t.group.title }} />
        <Stack.Screen name="help/index" options={{ title: a.menu.help }} />
        <Stack.Screen name="help/[topic]" options={{ title: '' }} />
      </Stack>
    </NavThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <I18nProvider>
            <ToastProvider>
              <StoreProvider>
                <Navigator />
              </StoreProvider>
            </ToastProvider>
          </I18nProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
