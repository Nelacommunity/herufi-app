import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { Feather } from '@expo/vector-icons';
import { Badge, Text } from '@/components/ui';
import { CheckinCard, rewardLabel } from '@/components/shop/checkin-card';
import { useI18n } from '@/i18n';
import { fmt } from '@/i18n/config';
import { getCheckin, myCodes, myGroups, type CheckinStatus } from '@/lib/engagement';
import { formatDate, formatPrice } from '@/lib/format';
import { useAsync } from '@/lib/use-async';
import { useStore } from '@/providers/store';
import { useToast } from '@/providers/toast';
import { radius, useTheme } from '@/theme';

/** Check-in streak, earned discount codes and the shopper's group buys. */
export default function Rewards() {
  const { colors } = useTheme();
  const { a, locale } = useI18n();
  const r = a.rewards;
  const { user } = useStore();
  const toast = useToast();
  const data = useAsync(async () => {
    const [checkin, codes, groups] = await Promise.all([getCheckin(), user ? myCodes(user.id) : [], user ? myGroups() : []]);
    return { checkin, codes, groups };
  }, [user?.id]);
  const [checkin, setCheckin] = useState<CheckinStatus | null>(null);
  const d = data.data;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 22, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={data.refreshing} onRefresh={() => { setCheckin(null); data.reload(); }} />}>
      <CheckinCard status={checkin ?? d?.checkin} onChange={(s) => { setCheckin(s); if (s.reward) data.reload(); }} />

      {user && (
        <View style={{ gap: 10 }}>
          <Text variant="h3">{r.codes}</Text>
          {d && !d.codes.length && <Text tone="muted">{r.noCodes}</Text>}
          {d?.codes.map((c) => {
            const used = c.usage_limit != null && c.used_count >= c.usage_limit;
            const expired = c.expired;
            return (
              <Pressable key={c.id} disabled={used || expired} onPress={async () => { await Clipboard.setStringAsync(c.code); toast({ tone: 'success', title: r.copied }); }}
                style={[styles.code, { borderColor: colors.border, opacity: used || expired ? 0.5 : 1 }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontWeight: '800', letterSpacing: 1 }}>{c.code}</Text>
                  <Text variant="small" tone="muted">
                    −{rewardLabel(c.type, c.value)}{c.min_subtotal > 0 ? ` · ${fmt(a.rewards.minOrder, { amount: formatPrice(c.min_subtotal) })}` : ''}
                  </Text>
                  {c.expires_at && <Text variant="small" tone="subtle">{fmt(r.expires, { date: formatDate(c.expires_at, locale, 'long') })}</Text>}
                </View>
                {used ? <Badge label={r.used} /> : expired ? <Badge label={r.expired} /> : <Feather name="copy" size={18} color={colors.foreground} />}
              </Pressable>
            );
          })}
        </View>
      )}

      {user && (
        <View style={{ gap: 10 }}>
          <Text variant="h3">{r.groups}</Text>
          {d && !d.groups.length && <Text tone="muted">{r.noGroups}</Text>}
          {d?.groups.map((g) => (
            <Pressable key={g.code} onPress={() => router.push({ pathname: '/group/[code]', params: { code: g.code } })} style={[styles.group, { borderColor: colors.border }]}>
              <View style={[styles.thumb, { backgroundColor: colors.surface2 }]}>
                {g.product?.image ? <Image source={g.product.image} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text numberOfLines={1} style={{ fontWeight: '600' }}>{g.product?.name}</Text>
                <Text variant="small" tone="muted">{formatPrice(g.unit_price)} · {g.joined}/{g.size}</Text>
              </View>
              <Badge tone={g.can_buy ? 'success' : g.status === 'open' ? 'sale' : 'neutral'} label={g.used ? r.used : r.status[g.status]} />
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  code: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderStyle: 'dashed', borderRadius: radius.lg, padding: 14 },
  group: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: radius.lg, padding: 10 },
  thumb: { width: 52, height: 52, borderRadius: radius.md, overflow: 'hidden' },
});
