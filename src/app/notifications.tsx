import { useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Button, EmptyState, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { fmt } from '@/i18n/config';
import { listNotices, markAllRead, noticeHref, type Notice } from '@/lib/engagement';
import { formatPrice, formatRelative } from '@/lib/format';
import { pushState, registerPush, type PushState } from '@/lib/push';
import { useAsync } from '@/lib/use-async';
import { useStore } from '@/providers/store';
import { radius, useTheme } from '@/theme';

const ICONS: Record<string, keyof typeof Feather.glyphMap> = {
  price_drop: 'trending-down', back_in_stock: 'package', group_joined: 'user-plus', group_complete: 'users', checkin_reward: 'gift',
};

/** Text for a notification, from its kind and data (same wording as the push message). */
export function noticeText(n: Pick<Notice, 'kind' | 'data'>, kinds: Record<string, [string, string]>) {
  const [title, body] = kinds[n.kind] ?? ['', ''];
  const d = n.data;
  return {
    title,
    body: fmt(body, {
      name: String(d.name ?? ''), code: String(d.code ?? ''), joined: Number(d.joined ?? 0), size: Number(d.size ?? 0),
      new: formatPrice(d.new_price as number), old: formatPrice(d.old_price as number), price: formatPrice(d.price as number),
    }),
  };
}

export default function Notifications() {
  const { colors } = useTheme();
  const { a, locale } = useI18n();
  const n = a.notifications;
  const { user } = useStore();
  const data = useAsync(() => (user ? listNotices() : Promise.resolve([])), [user?.id]);
  const [push, setPush] = useState<PushState>('unavailable');
  useEffect(() => { pushState().then(setPush).catch(() => {}); }, []);
  // Opening the inbox marks everything read (the list keeps showing which ones were new).
  useEffect(() => { if (user && data.data?.some((x) => !x.read_at)) markAllRead().catch(() => {}); }, [user, data.data]);

  if (!user) {
    return <EmptyState icon="bell" title={n.title} description={n.signIn} action={<Button title={a.signInTitle} onPress={() => router.push('/auth/sign-in')} />} />;
  }

  return (
    <FlatList
      data={data.data ?? []}
      keyExtractor={(x) => String(x.id)}
      refreshControl={<RefreshControl refreshing={data.refreshing} onRefresh={data.reload} />}
      contentContainerStyle={{ padding: 16, gap: 10, flexGrow: 1 }}
      ListHeaderComponent={<>
        {push === 'undetermined' || push === 'denied' ? (
          <View style={[styles.enable, { backgroundColor: colors.surface2 }]}>
            <Feather name="bell" size={20} color={colors.foreground} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontWeight: '700' }}>{n.enable}</Text>
              <Text variant="small" tone="muted">{n.enableDesc}</Text>
            </View>
            <Button size="sm" title={n.turnOn} onPress={async () => setPush(await registerPush(locale, true))} />
          </View>
        ) : null}
      </>}
      ListEmptyComponent={data.loading ? null : <EmptyState icon="bell" title={n.empty} description={n.emptyDesc} />}
      renderItem={({ item }) => {
        const { title, body } = noticeText(item, n.kinds);
        return (
          <Pressable onPress={() => router.push(noticeHref(item) as never)}
            style={({ pressed }) => [styles.row, { backgroundColor: item.read_at ? colors.background : colors.surface2, borderColor: colors.border, opacity: pressed ? 0.85 : 1 }]}>
            <View style={[styles.icon, { backgroundColor: colors.accentSoft }]}>
              <Feather name={ICONS[item.kind] ?? 'bell'} size={18} color={colors.accent} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontWeight: item.read_at ? '500' : '700' }}>{title}</Text>
              <Text variant="small" tone="muted">{body}</Text>
              <Text variant="small" tone="subtle" style={{ fontSize: 11 }}>{formatRelative(item.created_at, locale)}</Text>
            </View>
            {!item.read_at && <View style={[styles.unread, { backgroundColor: colors.sale }]} />}
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  enable: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.lg, padding: 14, marginBottom: 6 },
  row: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: radius.lg, borderWidth: 1, alignItems: 'flex-start' },
  icon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  unread: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
});
