import { useState } from 'react';
import { ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { Button, Skeleton, Text } from '@/components/ui';
import { RequireUser } from '@/components/shop/require-user';
import { useI18n } from '@/i18n';
import { fmt } from '@/i18n/config';
import { SITE } from '@/lib/constants';
import { formatDate, formatPrice } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useAsync } from '@/lib/use-async';
import { useToast } from '@/providers/toast';
import { radius, useTheme } from '@/theme';

type Reward = { code: string; type: 'percentage' | 'fixed'; value: number; expires_at: string | null; used: boolean };
type Me = { code: string; enabled: boolean; friend_type: Reward['type']; friend_value: number; reward_type: Reward['type']; reward_value: number; min_subtotal: number; coupon_days: number; joined: number; rewarded: number; rewards: Reward[] };

/** Invite friends (website referral programme, 0029): share link, stats, reward codes, and claiming a friend's code. */
function Invite() {
  const { a, locale } = useI18n();
  const x = a.x.invite;
  const toast = useToast();
  const { colors } = useTheme();
  const [code, setCode] = useState('');
  const [claiming, setClaiming] = useState(false);
  const data = useAsync(async () => {
    const { data: me, error } = await supabase.rpc('my_referral');
    if (error) throw error;
    return me as Me;
  }, []);
  const amount = (type: string, value: number) => (type === 'percentage' ? `${Number(value)}%` : formatPrice(Number(value)));

  if (!data.data) return <View style={{ padding: 16, gap: 12 }}>{data.loading && [0, 1].map((i) => <Skeleton key={i} style={{ height: 110, borderRadius: 16 }} />)}</View>;
  const me = data.data;
  const link = `${SITE.url.replace(/\/$/, '')}/?ref=${me.code}`;
  const friend = amount(me.friend_type, me.friend_value);

  const claim = async () => {
    setClaiming(true);
    const { data: res, error } = await supabase.rpc('claim_referral', { p_code: code.trim() });
    setClaiming(false);
    const r = res as { status: string; code?: string; type?: string; value?: number } | null;
    if (error || !r) { toast({ tone: 'error', title: x.claimErrors.invalid }); return; }
    if (r.status !== 'claimed') { toast({ tone: 'error', title: x.claimErrors[r.status] ?? x.claimErrors.invalid }); return; }
    setCode('');
    toast({ tone: 'success', title: fmt(x.claimed, { code: r.code ?? '', value: amount(r.type ?? 'fixed', Number(r.value)) }) });
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
      {me.enabled ? (
        <View style={{ gap: 4 }}>
          <Text>{fmt(x.intro, { friend, reward: amount(me.reward_type, me.reward_value) })}</Text>
          <Text variant="small" tone="muted">{fmt(x.minOrder, { amount: formatPrice(Number(me.min_subtotal)), days: me.coupon_days })}</Text>
        </View>
      ) : <Text tone="muted">{x.paused}</Text>}
      <View style={[styles.card, { borderColor: colors.border }]}>
        <Text style={{ fontFamily: 'monospace' }} selectable>{link}</Text>
        <Button title={x.share} icon="share" onPress={() => Share.share({ message: `${fmt(x.shareText, { friend })} ${link}` })} />
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {[[x.joined, me.joined], [x.rewarded, me.rewarded]].map(([label, n]) => (
          <View key={label as string} style={[styles.stat, { backgroundColor: colors.surface2 }]}><Text variant="h2">{String(n)}</Text><Text variant="small" tone="muted">{label}</Text></View>
        ))}
      </View>
      <Text variant="h3">{x.yourRewards}</Text>
      {me.rewards.length ? me.rewards.map((r) => (
        <View key={r.code} style={[styles.card, { borderColor: colors.border, opacity: r.used ? 0.6 : 1, flexDirection: 'row', alignItems: 'center' }]}>
          <View style={{ flex: 1 }}>
            <Text variant="label" selectable style={{ letterSpacing: 1 }}>{r.code}</Text>
            <Text variant="small" tone="muted">{amount(r.type, r.value)}{r.expires_at && !r.used ? ` · ${formatDate(r.expires_at, locale)}` : ''}</Text>
          </View>
          {r.used && <Text variant="small" tone="muted">{x.used}</Text>}
        </View>
      )) : <Text variant="small" tone="muted">{x.noRewards}</Text>}

      <View style={[styles.card, { borderColor: colors.border, marginTop: 8 }]}>
        <Text variant="label">{x.haveCode}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput value={code} onChangeText={setCode} placeholder={x.codePlaceholder} placeholderTextColor={colors.subtle} autoCapitalize="characters" autoCorrect={false}
            style={{ flex: 1, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.full, paddingHorizontal: 14, height: 44, color: colors.foreground }} />
          <Button title={x.claim} variant="secondary" loading={claiming} disabled={code.trim().length < 5} onPress={claim} />
        </View>
      </View>
    </ScrollView>
  );
}

export default function InviteScreen() {
  return <RequireUser><Invite /></RequireUser>;
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, padding: 16, gap: 10 },
  stat: { flex: 1, borderRadius: radius.lg, padding: 16, gap: 2 },
});
