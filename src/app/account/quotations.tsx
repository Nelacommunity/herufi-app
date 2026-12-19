import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, EmptyState, Skeleton, Text } from '@/components/ui';
import { RequireUser } from '@/components/shop/require-user';
import { useI18n } from '@/i18n';
import { fmt } from '@/i18n/config';
import { formatDate, formatPrice } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useAsync } from '@/lib/use-async';
import { docs, openDoc } from '@/lib/web';
import { useToast } from '@/providers/toast';
import { radius, useTheme } from '@/theme';

type Quote = { id: string; quote_number: string; total: number; is_wholesale: boolean; valid_until: string; created_at: string; items: { product_name: string; variant_label: string | null; quantity: number }[] };
type PriceRequest = { id: string; quantity: number; status: 'open' | 'answered' | 'closed'; offered_price: number | null; reply: string | null; created_at: string; product: { name: string } | null };

const todayTz = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Dar_es_Salaam' }).format(new Date());

function Quotations() {
  const { a, locale } = useI18n();
  const x = a.x;
  const toast = useToast();
  const { colors } = useTheme();
  const [busy, setBusy] = useState<string | null>(null);
  const data = useAsync(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { quotes: [] as Quote[], requests: [] as PriceRequest[] };
    const [q, r] = await Promise.all([
      supabase.from('quotes').select('id, quote_number, total, is_wholesale, valid_until, created_at, items').eq('user_id', user.id).order('created_at', { ascending: false }).limit(50),
      supabase.from('price_requests').select('id, quantity, status, offered_price, reply, created_at, product:products(name)').eq('user_id', user.id).order('created_at', { ascending: false }).limit(30),
    ]);
    return { quotes: (q.data ?? []) as Quote[], requests: (r.error ? [] : r.data ?? []) as unknown as PriceRequest[] };
  }, []);
  const today = todayTz();

  const act = async (key: string, fn: () => Promise<string | null>) => {
    setBusy(key);
    const err = await fn();
    setBusy(null);
    if (err) toast({ tone: 'error', title: err });
  };

  if (data.loading && !data.data) return <View style={{ padding: 16, gap: 12 }}>{[0, 1, 2].map((i) => <Skeleton key={i} style={{ height: 120, borderRadius: 16 }} />)}</View>;
  const quotes = data.data?.quotes ?? [];
  const requests = data.data?.requests ?? [];

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      {quotes.length === 0 && <EmptyState icon="file-text" title={x.docs.noQuotes} description={x.docs.noQuotesDesc} />}
      {quotes.map((q) => {
        const expired = q.valid_until < today;
        return (
          <View key={q.id} style={[styles.card, { borderColor: colors.border }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text variant="label">{q.quote_number}</Text>
                <Text variant="small" tone="muted">{formatDate(q.created_at, locale)}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text variant="label">{formatPrice(q.total)}</Text>
                <Text variant="small" tone={expired ? 'muted' : 'success'}>{expired ? x.docs.expired : fmt(x.docs.validUntil, { date: formatDate(`${q.valid_until}T12:00:00`, locale) })}</Text>
              </View>
            </View>
            <Text variant="small" tone="muted" numberOfLines={2}>{q.items.map((i) => `${i.product_name}${i.variant_label ? ` (${i.variant_label})` : ''} ×${i.quantity}`).join(', ')}</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title={x.docs.open} variant="secondary" size="sm" style={{ flex: 1 }} loading={busy === `o${q.id}`} onPress={() => act(`o${q.id}`, () => openDoc('quote-link', q.quote_number, locale))} />
              <Button title={x.docs.email} variant="secondary" size="sm" style={{ flex: 1 }} loading={busy === `e${q.id}`}
                onPress={() => act(`e${q.id}`, async () => { const r = await docs('email-quote', { number: q.quote_number, locale }); if (!r.ok) return r.error ?? 'Error'; toast({ tone: 'success', title: fmt(x.docs.sentTo, { email: r.email ?? '' }) }); return null; })} />
            </View>
          </View>
        );
      })}

      {requests.length > 0 && <Text variant="h3" style={{ marginTop: 12 }}>{x.docs.priceRequests}</Text>}
      {requests.map((r) => (
        <View key={r.id} style={[styles.card, { borderColor: colors.border }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text variant="label" style={{ flex: 1 }}>{r.product?.name ?? '—'}</Text>
            <Text variant="small" tone={r.status === 'answered' ? 'success' : 'muted'}>{r.status === 'open' ? x.docs.waiting : r.status === 'answered' ? x.docs.answered : x.docs.closed}</Text>
          </View>
          <Text variant="small" tone="muted">{r.quantity.toLocaleString()} · {formatDate(r.created_at, locale)}</Text>
          {r.offered_price != null && <Text style={{ fontWeight: '600' }}>{fmt(x.docs.offered, { price: formatPrice(r.offered_price) })}</Text>}
          {r.reply ? <Text tone="muted">{r.reply}</Text> : null}
        </View>
      ))}
    </ScrollView>
  );
}

export default function QuotationsScreen() {
  return <RequireUser><Quotations /></RequireUser>;
}

const styles = StyleSheet.create({ card: { borderWidth: 1, borderRadius: radius.lg, padding: 16, gap: 10 } });
