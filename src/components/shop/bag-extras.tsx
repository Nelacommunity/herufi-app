import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { fmt } from '@/i18n/config';
import { supabase } from '@/lib/supabase';
import { docs } from '@/lib/web';
import { useStore } from '@/providers/store';
import { useToast } from '@/providers/toast';
import { radius, useTheme } from '@/theme';

/** "Get a quotation" and "Save this bag" under the bag summary (signed-in shoppers; same as the website). */
export function BagExtras({ delivery, coupon, disabled }: { delivery: string; coupon: string | null; disabled: boolean }) {
  const { user, activeLines } = useStore();
  const { a, locale } = useI18n();
  const x = a.x;
  const toast = useToast();
  const { colors } = useTheme();
  const [busy, setBusy] = useState<'quote' | 'save' | null>(null);
  const [name, setName] = useState('');
  if (!user || !activeLines.length) return null;
  const items = activeLines.map((l) => ({ product_id: l.productId, variant_id: l.variantId, quantity: l.quantity }));

  const quote = async () => {
    setBusy('quote');
    const res = await docs('create-quote', { items, delivery, coupon, locale });
    setBusy(null);
    if (!res.ok) { toast({ tone: 'error', title: res.error ?? 'Something went wrong.' }); return; }
    toast({ tone: 'success', title: fmt(x.docs.quoteReady, { number: res.quoteNumber ?? '' }) });
    router.push('/account/quotations');
  };

  const save = async () => {
    if (name.trim().length < 1) return;
    setBusy('save');
    const { error } = await supabase.from('saved_carts').insert({ user_id: user.id, name: name.trim().slice(0, 60), items });
    setBusy(null);
    if (error) { toast({ tone: 'error', title: error.message.includes('TOO_MANY') ? 'You have 20 saved bags. Delete one first.' : 'Could not save the bag.' }); return; }
    setName('');
    toast({ tone: 'success', title: x.bags.saved });
  };

  return (
    <View style={{ gap: 10, marginTop: 6 }}>
      <Button title={x.docs.getQuote} icon="file-text" variant="secondary" loading={busy === 'quote'} disabled={disabled} onPress={quote} />
      <Text variant="small" tone="muted" style={{ textAlign: 'center' }}>{x.docs.getQuoteHint}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput value={name} onChangeText={setName} placeholder={x.bags.namePlaceholder} placeholderTextColor={colors.subtle} maxLength={60}
          style={{ flex: 1, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.full, paddingHorizontal: 14, height: 44, color: colors.foreground }} />
        <Button title={x.bags.save} variant="secondary" loading={busy === 'save'} disabled={!name.trim()} onPress={save} />
      </View>
    </View>
  );
}
