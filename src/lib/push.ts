import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { supabase } from '@/lib/supabase';

/**
 * Phone push notifications. The server (website /api/notifications/push) sends them via Expo; here we only
 * ask permission and register this phone's token for the signed-in shopper.
 * Needs a real device and an EAS project id (`eas init`); otherwise alerts still appear in the in-app inbox.
 */
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

export type PushState = 'granted' | 'denied' | 'undetermined' | 'unavailable';

const projectId = () =>
  (Constants.expoConfig?.extra?.eas?.projectId as string | undefined) ?? (Constants.easConfig?.projectId as string | undefined);

export function pushSupported() {
  return Platform.OS !== 'web' && Device.isDevice && Boolean(projectId());
}

export async function pushState(): Promise<PushState> {
  if (!pushSupported()) return 'unavailable';
  const { status } = await Notifications.getPermissionsAsync();
  return status as PushState;
}

/** Registers this phone for the signed-in shopper. With `ask`, shows the system permission prompt if needed. */
export async function registerPush(locale: string, ask = false): Promise<PushState> {
  if (!pushSupported()) return 'unavailable';
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted' && ask) ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== 'granted') return status as PushState;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'Herufi', importance: Notifications.AndroidImportance.HIGH });
  }
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: projectId() });
  await supabase.rpc('register_push_token', { p_token: token, p_locale: locale, p_platform: Platform.OS });
  return 'granted';
}

export async function unregisterPush() {
  if (!pushSupported()) return;
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: projectId() });
    await supabase.rpc('unregister_push_token', { p_token: token });
  } catch {
    /* nothing registered */
  }
}
