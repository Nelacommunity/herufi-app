import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, EmptyState, IconButton, Skeleton, Text } from '@/components/ui';
import { RequireUser } from '@/components/shop/require-user';
import { useI18n } from '@/i18n';
import { fmt } from '@/i18n/config';
import { formatDate } from '@/lib/format';
import { addItemsToBag } from '@/lib/reorder';
import { supabase } from '@/lib/supabase';
import { useAsync } from '@/lib/use-async';
import { useStore } from '@/providers/store';
import { useToast } from '@/providers/toast';
import { radius, useTheme } from '@/theme';

type Bag = { id: string; name: string; items: { product_id: string; variant_id: string | null; quantity: number }[]; created_at: string };

function SavedBags() {
  const { a, locale } = useI18n();
  const x = a.x;
  const toast = useToast();
  const { colors } = useTheme();
  const { addToCart } = useStore();
  const [busy, setBusy] = useState<string | null>(null);
  const data = useAsync(async () => {
    const { data: rows, error } = await supabase.from('saved_carts').select('id, name, items, created_at').order('created_at', { ascending: false });
    return error ? [] : (rows ?? []) as Bag[];
  }, []);

  const add = async (bag: Bag) => {
    setBusy(bag.id);
    const { added, skipped } = await addItemsToBag(bag.items, addToCart);
    setBusy(null);
    if (!added) { toast({ tone: 'error', title: x.reorder.nothing }); return; }
    toast({ tone: 'success', title: x.reorder.added, description: skipped ? fmt(x.reorder.skipped, { n: skipped }) : undefined });
    router.navigate('/bag');
  };
  const remove = async (bag: Bag) => {
    await supabase.from('saved_carts').delete().eq('id', bag.id);
    data.reload();
  };

  if (data.loading && !data.data) return <View style={{ padding: 16, gap: 12 }}>{[0, 1].map((i) => <Skeleton key={i} style={{ height: 90, borderRadius: 16 }} />)}</View>;
  const bags = data.data ?? [];
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      {bags.length === 0 && <EmptyState icon="shopping-bag" title={x.bags.empty} description={x.bags.emptyDesc} />}
      {bags.map((b) => (
        <View key={b.id} style={[styles.card, { borderColor: colors.border }]}>
          <View style={{ flex: 1 }}>
            <Text variant="label">{b.name}</Text>
            <Text variant="small" tone="muted">{fmt(x.bags.items, { n: b.items.reduce((n, i) => n + i.quantity, 0) })} · {formatDate(b.created_at, locale)}</Text>
          </View>
          <Button title={x.bags.addToBag} size="sm" loading={busy === b.id} onPress={() => add(b)} />
          <IconButton name="trash-2" label={x.bags.remove} onPress={() => remove(b)} />
        </View>
      ))}
    </ScrollView>
  );
}

export default function SavedBagsScreen() {
  return <RequireUser><SavedBags /></RequireUser>;
}

const styles = StyleSheet.create({ card: { borderWidth: 1, borderRadius: radius.lg, padding: 16, gap: 10, flexDirection: 'row', alignItems: 'center' } });
