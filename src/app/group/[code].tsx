import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Button, EmptyState, ErrorState, Skeleton, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { fmt } from '@/i18n/config';
import { SITE } from '@/lib/constants';
import { errorCode, getGroup, joinGroup, startGroup, type GroupInfo } from '@/lib/engagement';
import { formatDate, formatPrice } from '@/lib/format';
import { useAsync } from '@/lib/use-async';
import { useStore } from '@/providers/store';
import { useToast } from '@/providers/toast';
import { radius, useTheme } from '@/theme';

function useCountdown(until: string | undefined, active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  if (!until) return '';
  const ms = Math.max(0, new Date(until).getTime() - now);
  const h = Math.floor(ms / 3_600_000), m = Math.floor((ms % 3_600_000) / 60_000), s = Math.floor((ms % 60_000) / 1000);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function GroupScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const tg = t.group;
  const { user } = useStore();
  const toast = useToast();
  const data = useAsync(() => getGroup(code), [code, user?.id]);
  const [override, setOverride] = useState<GroupInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const g = override?.code === code.toUpperCase() ? override : data.data;
  const left = useCountdown(g?.expires_at, g?.status === 'open');
  const reload = data.reload;
  useFocusEffect(useCallback(() => { setOverride(null); reload(); }, [reload]));

  if (data.error && !g) return <ErrorState onRetry={data.reload} />;
  if (!g) {
    if (data.loading) return <View style={{ padding: 16, gap: 16 }}><Skeleton style={{ height: 120, borderRadius: 16 }} /><Skeleton style={{ height: 80, borderRadius: 16 }} /></View>;
    return <EmptyState icon="users" title={tg.title} description={tg.notFound} action={<Button title={t.common.shopNow} variant="secondary" onPress={() => router.navigate('/shop')} />} />;
  }
  const p = g.product;

  async function run(fn: () => Promise<GroupInfo>, success?: string) {
    if (!user) return router.push('/auth/sign-in');
    setBusy(true);
    try {
      const next = await fn();
      if (next.code !== g!.code) router.replace({ pathname: '/group/[code]', params: { code: next.code } });
      else setOverride(next);
      if (success) toast({ tone: 'success', title: success });
    } catch (e) {
      toast({ tone: 'error', title: tg.errors[errorCode(e)] });
    } finally {
      setBusy(false);
    }
  }

  const invite = () => Share.share({
    message: fmt(tg.shareMessage, { name: p?.name ?? '', price: formatPrice(g.unit_price), url: `${SITE.url}/group/${g.code}` }),
  }).catch(() => {});

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={data.refreshing} onRefresh={() => { setOverride(null); data.reload(); }} />}>
      {p && (
        <View style={[styles.product, { borderColor: colors.border }]}>
          <View style={[styles.thumb, { backgroundColor: colors.surface2 }]}>
            {p.image ? <Image source={p.image} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text numberOfLines={2} style={{ fontWeight: '600' }} onPress={() => router.push({ pathname: '/product/[slug]', params: { slug: p.slug } })}>{p.name}</Text>
            <Text style={{ fontSize: 20, fontWeight: '800', color: colors.sale }}>{formatPrice(g.unit_price)} <Text variant="small" tone="muted">{tg.groupPrice}</Text></Text>
            <Text variant="small" tone="muted">{tg.alone}: {formatPrice(p.price)} · {fmt(tg.save, { amount: formatPrice(p.price - g.unit_price) })}</Text>
          </View>
        </View>
      )}

      <View style={styles.slots}>
        {Array.from({ length: g.size }, (_, i) => g.members[i]).map((m, i) => (
          <View key={i} style={{ alignItems: 'center', gap: 4 }}>
            <View style={[styles.slot, m ? { backgroundColor: colors.foreground } : { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.borderStrong }]}>
              {m ? <Text style={{ color: colors.background, fontSize: 20, fontWeight: '700' }}>{m.initial}</Text> : <Feather name="user-plus" size={20} color={colors.muted} />}
            </View>
            <Text variant="small" tone="muted" style={{ height: 16 }}>{m?.me ? tg.you : m?.leader ? tg.leader : ''}</Text>
          </View>
        ))}
      </View>

      <View style={{ alignItems: 'center', gap: 6 }}>
        {g.status === 'open' && (
          <>
            <Text style={{ fontWeight: '700' }}>{fmt(tg.toGo, { n: g.size - g.joined })}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Feather name="clock" size={14} color={colors.muted} />
              <Text tone="muted" style={{ fontVariant: ['tabular-nums'] }}>{fmt(tg.endsIn, { time: left })}</Text>
            </View>
          </>
        )}
        {g.status === 'complete' && <Text style={{ fontWeight: '800', fontSize: 18, color: colors.success }}>{tg.complete}</Text>}
        {g.status === 'expired' && <Text tone="muted">{tg.expired}</Text>}
      </View>

      <View style={{ gap: 10 }}>
        {g.status === 'open' && !g.am_member && (
          <Button size="lg" title={user ? `${tg.join} · ${formatPrice(g.unit_price)}` : tg.signInToJoin} loading={busy} onPress={() => run(() => joinGroup(g.code), tg.joined)} />
        )}
        {g.status === 'open' && g.am_member && (
          <>
            <Text variant="small" tone="muted" style={{ textAlign: 'center' }}>{tg.joined}</Text>
            <Button size="lg" icon="share-2" title={tg.invite} onPress={invite} />
          </>
        )}
        {g.can_buy && p && (
          <>
            <Text variant="small" tone="muted" style={{ textAlign: 'center' }}>{fmt(tg.completeDesc, { date: formatDate(g.price_until!, locale, 'long') })}</Text>
            <Button size="lg" icon="shopping-bag" title={tg.buy} onPress={() => router.push({ pathname: '/product/[slug]', params: { slug: p.slug } })} />
          </>
        )}
        {g.used && <Text variant="small" tone="muted" style={{ textAlign: 'center' }}>{tg.used}</Text>}
        {g.status === 'complete' && !g.am_member && <Text variant="small" tone="muted" style={{ textAlign: 'center' }}>{tg.full}</Text>}
        {(g.status === 'expired' || (g.status === 'complete' && !g.am_member)) && p?.in_stock && (
          <Button size="lg" variant="secondary" title={tg.startNew} loading={busy} onPress={() => run(() => startGroup(p.id))} />
        )}
      </View>

      <Text variant="small" tone="muted" style={{ textAlign: 'center', paddingHorizontal: 12 }}>
        {fmt(tg.how, { n: g.size, hours: g.hours, price: formatPrice(g.unit_price) })}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  product: { flexDirection: 'row', gap: 14, borderWidth: 1, borderRadius: radius.xl, padding: 12 },
  thumb: { width: 92, height: 92, borderRadius: radius.lg, overflow: 'hidden' },
  slots: { flexDirection: 'row', justifyContent: 'center', gap: 14, paddingTop: 8 },
  slot: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
});
