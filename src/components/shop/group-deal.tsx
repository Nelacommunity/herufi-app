import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Button, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { fmt } from '@/i18n/config';
import { errorCode, getGroupDeal, myGroups, startGroup } from '@/lib/engagement';
import { formatDate, formatPrice } from '@/lib/format';
import { useAsync } from '@/lib/use-async';
import { useStore } from '@/providers/store';
import { useToast } from '@/providers/toast';
import { radius, useTheme } from '@/theme';

/** "Team up and save" on a product with a group price: start a group, or pick up the shopper's own group. */
export function GroupDeal({ productId, price, extra, inStock }: { productId: string; price: number; extra: number; inStock: boolean }) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const tg = t.group;
  const { user } = useStore();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const data = useAsync(async () => {
    const deal = await getGroupDeal(productId);
    const mine = deal && user ? (await myGroups()).find((g) => g.product?.id === productId && (g.status === 'open' || g.can_buy)) ?? null : null;
    return { deal, mine };
  }, [productId, user?.id]);
  const deal = data.data?.deal;
  const mine = data.data?.mine;
  if (!deal || !(deal.price < price)) return null;
  const groupUnit = (mine?.unit_price ?? deal.price) + extra;

  async function start() {
    if (!user) return router.push('/auth/sign-in');
    setBusy(true);
    try {
      const g = await startGroup(productId);
      router.push({ pathname: '/group/[code]', params: { code: g.code } });
    } catch (e) {
      toast({ tone: 'error', title: tg.errors[errorCode(e)] });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.saleSoft }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Feather name="users" size={18} color={colors.sale} />
        <Text style={{ fontWeight: '700', flex: 1 }}>{tg.title}</Text>
        <Text variant="small" tone="sale" style={{ fontWeight: '700' }}>{fmt(tg.save, { amount: formatPrice(price - (mine?.unit_price ?? deal.price)) })}</Text>
      </View>
      <Text>
        <Text style={{ fontSize: 20, fontWeight: '800', color: colors.sale }}>{formatPrice(groupUnit)}</Text>
        <Text variant="small" tone="muted">  {tg.groupPrice} · {fmt(tg.people, { n: mine?.size ?? deal.size })}</Text>
      </Text>
      {mine?.can_buy ? (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Feather name="check-circle" size={16} color={colors.success} />
          <Text variant="small" style={{ flex: 1, fontWeight: '600' }}>{tg.complete} {fmt(tg.completeDesc, { date: formatDate(mine.price_until!, locale, 'long') })}</Text>
        </View>
      ) : mine ? (
        <Button size="sm" title={`${fmt(tg.toGo, { n: mine.size - mine.joined })} · ${tg.invite}`} icon="share-2"
          onPress={() => router.push({ pathname: '/group/[code]', params: { code: mine.code } })} />
      ) : (
        <>
          <Text variant="small" tone="muted">{fmt(tg.how, { n: deal.size, hours: deal.hours, price: formatPrice(groupUnit) })}</Text>
          <Button size="sm" title={tg.start} icon="users" loading={busy} disabled={!inStock} onPress={start} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: 14, gap: 8 },
});
