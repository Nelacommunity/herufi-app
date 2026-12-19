import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Button, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { fmt } from '@/i18n/config';
import { formatDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useAsync } from '@/lib/use-async';
import { useToast } from '@/providers/toast';
import { radius, useTheme } from '@/theme';

type Report = {
  age_months?: number | null; usage?: string; has_defects?: boolean | null; defects?: string; test_notes?: string; all_functions_work?: boolean | null;
  included?: string; original_box?: boolean; has_battery?: boolean | null; battery_health?: number | null; warranty_days?: number | null; inspected_at?: string | null;
};

/**
 * The condition report of a used item (website 0030). Read on its own, so products on databases without that
 * migration simply show nothing.
 */
export function ConditionReport({ productId }: { productId: string }) {
  const { a, locale } = useI18n();
  const u = a.x.used;
  const { colors } = useTheme();
  const data = useAsync(async () => {
    const { data: row, error } = await supabase.from('products').select('used_condition, used_report').eq('id', productId).eq('is_used', true).maybeSingle();
    return error || !row ? null : (row as { used_condition: string | null; used_report: Report | null });
  }, [productId]);
  if (!data.data) return null;
  const grade = data.data.used_condition;
  const r = data.data.used_report ?? {};
  const rows: [string, string][] = [
    ...(r.age_months != null ? [[u.age, fmt(u.ageMonths, { n: r.age_months })] as [string, string]] : []),
    [u.usage, r.usage ?? ''],
    [u.defects, r.has_defects ? r.defects ?? '' : u.noDefects],
    [u.tested, `${r.test_notes ?? ''}\n${r.all_functions_work ? u.functions : u.notAll}`],
    [u.included, `${r.included ?? ''}${r.original_box ? `\n${u.box}` : ''}`],
    ...(r.has_battery && r.battery_health != null ? [[u.battery, `${r.battery_health}%`] as [string, string]] : []),
    [u.warranty, r.warranty_days ? fmt(u.warrantyDays, { n: r.warranty_days }) : u.asIs],
  ];
  return (
    <View style={[styles.card, { borderColor: colors.border }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text variant="h3">{u.report}</Text>
        {grade && <View style={{ backgroundColor: colors.foreground, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}><Text variant="small" style={{ color: colors.background, fontWeight: '700' }}>{u.grades[grade]}</Text></View>}
      </View>
      {grade && <Text variant="small" tone="muted">{u.gradeHelp[grade]}</Text>}
      {rows.map(([k, v]) => (
        <View key={k} style={{ gap: 2, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: 8 }}>
          <Text variant="label">{k}</Text>
          <Text tone="muted">{v}</Text>
        </View>
      ))}
      {r.inspected_at && (
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <Feather name="check-circle" size={15} color={colors.success} />
          <Text variant="small" tone="success" style={{ fontWeight: '600', flex: 1 }}>{fmt(u.inspected, { date: formatDate(r.inspected_at, locale, 'long') })}</Text>
        </View>
      )}
      <Text variant="small" tone="subtle">{u.oneOnly}</Text>
    </View>
  );
}

/** Wholesalers ask for a price on quantities above the product's price tiers (website 0029). */
export function PriceRequest({ productId, suggested }: { productId: string; suggested: number }) {
  const { a } = useI18n();
  const r = a.x.priceRequest;
  const toast = useToast();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState(String(suggested));
  const [target, setTarget] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const input = { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 12, minHeight: 44, color: colors.foreground } as const;

  const send = async () => {
    const quantity = Math.floor(Number(qty.replace(/[,\s]/g, '')));
    if (!(quantity > 0)) return;
    setBusy(true);
    const t = Number(target.replace(/[,\s]/g, ''));
    const { error } = await supabase.rpc('request_wholesale_price', { p_product_id: productId, p_quantity: quantity, p_target_price: t > 0 ? t : null, p_message: message });
    setBusy(false);
    if (error) { toast({ tone: 'error', title: error.message.includes('TOO_MANY') ? 'Too many requests today.' : 'Could not send the request.' }); return; }
    setOpen(false);
    toast({ tone: 'success', title: r.sent });
  };

  return (
    <View style={[styles.card, { borderColor: colors.surface2, backgroundColor: colors.surface2 }]}>
      <Text variant="label">{r.title}</Text>
      <Text variant="small" tone="muted">{r.intro}</Text>
      {open ? (
        <View style={{ gap: 8 }}>
          <Text variant="small">{r.quantity}</Text>
          <TextInput value={qty} onChangeText={setQty} keyboardType="number-pad" style={input} />
          <Text variant="small">{r.target}</Text>
          <TextInput value={target} onChangeText={setTarget} keyboardType="decimal-pad" style={input} />
          <Text variant="small">{r.message}</Text>
          <TextInput value={message} onChangeText={setMessage} multiline maxLength={1000} style={[input, { minHeight: 80, paddingTop: 10, textAlignVertical: 'top' }]} />
          <Button title={r.send} loading={busy} onPress={send} />
        </View>
      ) : <Button title={r.send} variant="secondary" onPress={() => setOpen(true)} />}
    </View>
  );
}

const styles = StyleSheet.create({ card: { borderWidth: 1, borderRadius: radius.lg, padding: 16, gap: 10 } });
