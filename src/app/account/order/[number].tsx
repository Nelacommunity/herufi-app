import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Button, Divider, ErrorState, Skeleton, Text } from '@/components/ui';
import { OrderStatusBadge, OrderTimeline } from '@/components/shop/order-status';
import { RequireUser } from '@/components/shop/require-user';
import { useI18n } from '@/i18n';
import { fmt } from '@/i18n/config';
import { formatDate, formatPrice } from '@/lib/format';
import { getMyOrder } from '@/lib/queries';
import { useAsync } from '@/lib/use-async';
import { supabase } from '@/lib/supabase';
import { docs, openDoc } from '@/lib/web';
import { addItemsToBag } from '@/lib/reorder';
import { useStore } from '@/providers/store';
import { useToast } from '@/providers/toast';
import { radius, useTheme } from '@/theme';

function OrderDetail() {
  const { number } = useLocalSearchParams<{ number: string }>();
  const { colors } = useTheme();
  const { t, a, locale } = useI18n();
  const x = a.x;
  const { addToCart } = useStore();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const data = useAsync(() => getMyOrder(number), [number]);
  // Scan history (website 0031); empty before that migration.
  const tracking = useAsync(async () => {
    const o = await getMyOrder(number);
    if (!o) return [];
    const { data: rows, error } = await supabase.from('order_tracking').select('event, created_at').eq('order_id', o.id).order('created_at', { ascending: false });
    return error ? [] : (rows ?? []) as { event: string; created_at: string }[];
  }, [number]);
  if (data.error) return <ErrorState onRetry={data.reload} />;
  const o = data.data;
  if (!o) return <View style={{ padding: 16, gap: 12 }}>{data.loading && [0, 1, 2].map((i) => <Skeleton key={i} style={{ height: 90, borderRadius: 16 }} />)}</View>;
  const ad = o.shipping_address;
  const dep = o as unknown as { payment_plan?: string; deposit_amount?: number; balance_amount?: number; balance_status?: string; balance_due_at?: string | null };
  const paid = o.payment_status === 'paid' || o.payment_status === 'refunded';
  const balanceOpen = o.payment_status === 'paid' && o.status !== 'cancelled' && (dep.balance_status === 'due' || dep.balance_status === 'not_due');
  const run = async (key: string, fn: () => Promise<string | null>) => {
    setBusy(key);
    const err = await fn().catch(() => 'Something went wrong.');
    setBusy(null);
    if (err) toast({ tone: 'error', title: err });
  };
  const buyAgain = () => run('buy', async () => {
    const { added, skipped } = await addItemsToBag(o.items.map((i) => ({ product_id: i.product_id, variant_label: i.variant, quantity: i.quantity })), addToCart);
    if (!added) return x.reorder.nothing;
    toast({ tone: 'success', title: x.reorder.added, description: skipped ? fmt(x.reorder.skipped, { n: skipped }) : undefined });
    router.navigate('/bag');
    return null;
  });
  const emailInvoice = () => run('email', async () => {
    const res = await docs('email-invoice', { number: o.order_number, locale });
    if (!res.ok) return res.error ?? 'Something went wrong.';
    toast({ tone: 'success', title: fmt(x.docs.sentTo, { email: res.email ?? '' }) });
    return null;
  });
  const saved = Number((o as { shipping_saved?: number }).shipping_saved ?? 0);
  const row = (label: string, value: string, tone?: 'success') => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}><Text tone={tone ?? 'muted'}>{label}</Text><Text tone={tone}>{value}</Text></View>
  );

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
      <Stack.Screen options={{ title: fmt(t.account.order, { number: o.order_number }) }} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text tone="muted">{fmt(t.account.placedOn, { date: formatDate(o.created_at, locale, 'long') })}</Text>
        <OrderStatusBadge status={o.status} />
      </View>
      <View style={[styles.card, { borderColor: colors.border, gap: 14 }]}>
        <OrderTimeline status={o.status} shipDate={o.ship_date} />
        {(tracking.data?.length ?? 0) > 0 && (
          <View style={{ gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: 12 }}>
            <Text variant="label">{x.tracking.title}</Text>
            {tracking.data!.map((e, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 6, backgroundColor: i === 0 ? colors.foreground : colors.borderStrong }} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: i === 0 ? '600' : '400' }}>{x.tracking.events[e.event] ?? e.event}</Text>
                  <Text variant="small" tone="muted">{new Date(e.created_at).toLocaleString(locale === 'sw' ? 'sw-TZ' : 'en-GB', { timeZone: 'Africa/Dar_es_Salaam', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </View>

      {dep.payment_plan === 'deposit' && o.payment_status !== 'pending' && (
        <View style={[styles.card, { borderColor: dep.balance_status === 'due' ? colors.sale : colors.surface2, backgroundColor: dep.balance_status === 'due' ? colors.saleSoft : colors.surface2, gap: 8 }]}>
          {row(x.deposit.depositPaid, formatPrice(dep.deposit_amount ?? 0))}
          {row(dep.balance_status === 'paid' ? x.deposit.balancePaid : x.deposit.balanceDue, formatPrice(dep.balance_amount ?? 0))}
          <Text tone={dep.balance_status === 'due' ? 'sale' : 'muted'} style={{ fontWeight: dep.balance_status === 'due' ? '600' : '400' }}>
            {dep.balance_status === 'due' && dep.balance_due_at ? fmt(x.deposit.balanceDueBy, { date: formatDate(dep.balance_due_at, locale, 'long') })
              : dep.balance_status === 'not_due' ? x.deposit.balanceNotDue
              : dep.balance_status === 'forfeited' ? x.deposit.forfeited : x.deposit.balancePaid}
          </Text>
          {balanceOpen && <Button title={x.deposit.payBalance} variant={dep.balance_status === 'due' ? 'primary' : 'secondary'} loading={busy === 'bal'}
            onPress={() => run('bal', async () => { const err = await openDoc('balance-link', o.order_number, locale); data.reload(); return err; })} />}
        </View>
      )}

      {[
        ['map-pin', t.account.shippingAddress, `${ad.full_name}\n${ad.line1}${ad.line2 ? `, ${ad.line2}` : ''}\n${ad.city}${ad.region ? `, ${ad.region}` : ''}${ad.phone ? `\n${ad.phone}` : ''}`],
        ['truck', t.shipping.method, t.shipping.methods[o.delivery_method]?.label ?? o.delivery_method],
        ['credit-card', t.account.payment, `${fmt(t.checkout.endingIn, { brand: o.payment_method?.brand ?? '', last4: o.payment_method?.last4 ?? '••••' })}\n${t.account.paymentStatus[o.payment_status] ?? o.payment_status}`],
      ].map(([icon, title, text]) => (
        <View key={title} style={[styles.card, { backgroundColor: colors.surface2, borderColor: colors.surface2, flexDirection: 'row', gap: 12 }]}>
          <Feather name={icon as 'truck'} size={18} color={colors.foreground} />
          <View style={{ flex: 1, gap: 4 }}><Text variant="label">{title}</Text><Text tone="muted">{text}</Text></View>
        </View>
      ))}

      <View style={[styles.card, { borderColor: colors.border, gap: 12 }]}>
        {o.items.map((i) => (
          <View key={i.id} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <View style={[styles.thumb, { backgroundColor: colors.surface2 }]}>{i.image_url && <Image source={i.image_url} style={StyleSheet.absoluteFill} contentFit="cover" />}</View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={2} style={{ fontWeight: '500' }}>{i.product_name}</Text>
              <Text variant="small" tone="muted">{[i.variant, fmt(t.checkout.qty, { n: i.quantity })].filter(Boolean).join(' · ')}</Text>
            </View>
            <Text variant="label">{formatPrice(i.price * i.quantity)}</Text>
          </View>
        ))}
        <Divider />
        {row(t.summary.subtotal, formatPrice(o.subtotal))}
        {Number(o.discount) > 0 && row(`${t.summary.discount} (${o.coupon_code})`, `−${formatPrice(o.discount)}`, 'success')}
        {row(t.summary.shipping, Number(o.shipping) === 0 ? t.common.free : formatPrice(o.shipping))}
        {row(t.summary.tax, formatPrice(o.tax))}
        <Divider />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text variant="h3">{t.summary.total}</Text><Text variant="h3">{formatPrice(o.total)}</Text></View>
        {saved > 0 && <Text tone="success" style={{ textAlign: 'right', fontWeight: '600' }}>{fmt(t.shipping.youSaved, { amount: formatPrice(saved) })}</Text>}
      </View>

      <View style={[styles.card, { borderColor: colors.border, gap: 10 }]}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <Feather name="file-text" size={18} color={colors.foreground} />
          <Text variant="label" style={{ flex: 1 }}>{paid ? x.docs.invoice : x.docs.proforma}</Text>
        </View>
        <Text variant="small" tone="muted">{paid ? x.docs.invoiceHint : x.docs.proformaHint}</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title={x.docs.open} variant="secondary" style={{ flex: 1 }} loading={busy === 'pdf'} onPress={() => run('pdf', () => openDoc('invoice-link', o.order_number, locale))} />
          <Button title={x.docs.email} variant="secondary" style={{ flex: 1 }} loading={busy === 'email'} onPress={emailInvoice} />
        </View>
      </View>

      {o.payment_status !== 'pending' && <Button title={x.reorder.buyAgain} icon="shopping-bag" variant="secondary" loading={busy === 'buy'} onPress={buyAgain} />}
    </ScrollView>
  );
}

export default function OrderScreen() {
  return <RequireUser><OrderDetail /></RequireUser>;
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, padding: 16 },
  thumb: { width: 52, height: 64, borderRadius: 8, overflow: 'hidden' },
});
