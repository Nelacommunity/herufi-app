import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import { Button, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { fmt } from '@/i18n/config';
import { checkIn, flushPushes, type CheckinStatus } from '@/lib/engagement';
import { formatDate, formatPrice } from '@/lib/format';
import { useToast } from '@/providers/toast';
import { radius, useTheme } from '@/theme';

export const rewardLabel = (type: 'percentage' | 'fixed', value: number) => (type === 'percentage' ? `${value}%` : formatPrice(value));

/** Daily check-in streak. Renders nothing when check-in is off or not set up in the database. */
export function CheckinCard({ status, onChange }: { status: CheckinStatus | null | undefined; onChange: (s: CheckinStatus) => void }) {
  const { colors } = useTheme();
  const { t, a, locale } = useI18n();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const r = a.rewards;
  if (!status?.enabled) return null;
  const reward = rewardLabel(status.reward_type, Number(status.reward_value));
  const done = status.progress ?? 0;

  async function go() {
    setBusy(true);
    try {
      const next = await checkIn();
      onChange(next);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (next.reward) void flushPushes();
    } catch {
      toast({ tone: 'error', title: t.errors.generic });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.surface2 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Feather name="calendar" size={18} color={colors.accent} />
        <Text style={{ fontWeight: '700', flex: 1 }}>{r.checkin}</Text>
        {status.signed_in && <Text variant="small" tone="muted">{fmt(r.progress, { n: done, total: status.cycle })}</Text>}
      </View>
      <Text variant="small" tone="muted">
        {fmt(r.checkinDesc, { n: status.cycle, reward })}{Number(status.min_subtotal) > 0 ? ` ${fmt(r.minOrder, { amount: formatPrice(status.min_subtotal) })}` : ''}
      </Text>

      {status.signed_in && status.cycle <= 14 && (
        <View style={styles.dots}>
          {Array.from({ length: status.cycle }, (_, i) => {
            const on = i < done, last = i === status.cycle - 1;
            return (
              <View key={i} style={[styles.dot, { backgroundColor: on ? colors.accent : colors.background, borderColor: on ? colors.accent : colors.border }]}>
                {last ? <Feather name="gift" size={13} color={on ? colors.background : colors.muted} /> : on ? <Feather name="check" size={13} color={colors.background} /> : null}
              </View>
            );
          })}
        </View>
      )}

      {status.reward && (
        <Pressable onPress={async () => { await Clipboard.setStringAsync(status.reward!.code); toast({ tone: 'success', title: r.copied }); }}
          style={[styles.reward, { borderColor: colors.accent }]} accessibilityRole="button" accessibilityLabel={`${r.copy} ${status.reward.code}`}>
          <Text style={{ fontWeight: '700' }}>{r.earned}</Text>
          <Text variant="small" tone="muted">{fmt(r.earnedDesc, { code: status.reward.code, date: formatDate(status.reward.expires_at, locale, 'long') })}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
            <Text style={{ fontWeight: '800', letterSpacing: 1 }}>{status.reward.code}</Text>
            <Feather name="copy" size={14} color={colors.foreground} />
          </View>
        </Pressable>
      )}

      {!status.signed_in ? (
        <Button size="sm" variant="secondary" title={r.signIn} onPress={() => router.push('/auth/sign-in')} />
      ) : status.checked_today ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Feather name="check-circle" size={16} color={colors.success} />
          <Text variant="small" style={{ fontWeight: '600' }}>{r.checkedIn}</Text>
          <Text variant="small" tone="muted" style={{ flex: 1 }} numberOfLines={1}> · {r.tomorrow}</Text>
        </View>
      ) : (
        <Button size="sm" icon="check" title={r.checkIn} loading={busy} onPress={go} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl, padding: 16, gap: 10 },
  dots: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  dot: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  reward: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: radius.lg, padding: 12, gap: 2 },
});
