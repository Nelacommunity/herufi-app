import { View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { fmt } from '@/i18n/config';
import { formatDayMonth } from '@/lib/format';
import { dateOnly } from '@/lib/shipping';
import type { OrderStatus } from '@/lib/types';
import { radius, useTheme } from '@/theme';

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const tone: Record<OrderStatus, [string, string]> = {
    pending: [colors.surface2, colors.muted], confirmed: [colors.accentSoft, colors.accent], processing: [colors.surface2, colors.warning],
    shipped: [colors.surface2, '#2563eb'], delivered: [colors.successSoft, colors.success], cancelled: [colors.saleSoft, colors.sale],
  };
  const [bg, fg] = tone[status];
  return (
    <View style={{ backgroundColor: bg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.full, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: fg }} />
      <Text style={{ color: fg, fontSize: 12, fontWeight: '700' }}>{t.status[status]}</Text>
    </View>
  );
}

const FLOW: OrderStatus[] = ['confirmed', 'processing', 'shipped', 'delivered'];

/** confirmed → packed (in the China warehouse) → in transit (the batch has left) → delivered. */
export function OrderTimeline({ status, shipDate }: { status: OrderStatus; shipDate?: string }) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  if (status === 'cancelled') return <Text tone="sale" style={{ fontWeight: '600' }}>{t.account.cancelledNote}</Text>;
  const current = status === 'pending' ? -1 : FLOW.indexOf(status);
  return (
    <View style={{ gap: 14 }}>
    <View style={{ flexDirection: 'row' }}>
      {FLOW.map((s, i) => (
        <View key={s} style={{ flex: 1, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: i <= current ? colors.foreground : colors.surface2, borderWidth: 1, borderColor: i <= current ? colors.foreground : colors.borderStrong }} />
            {i < FLOW.length - 1 && <View style={{ flex: 1, height: 2, backgroundColor: i < current ? colors.foreground : colors.border }} />}
          </View>
          <Text variant="small" tone={i <= current ? 'default' : 'subtle'} style={{ fontWeight: '600' }}>{t.status[s]}</Text>
          <Text variant="small" tone="subtle" style={{ fontSize: 11, paddingRight: 4 }}>{t.statusHint[s]}</Text>
        </View>
      ))}
    </View>
    {shipDate && status !== 'delivered' ? (
      <View style={{ flexDirection: 'row', gap: 8, paddingTop: 12, borderTopWidth: 1, borderColor: colors.border }}>
        <Feather name="anchor" size={15} color={colors.muted} style={{ marginTop: 2 }} />
        <Text variant="small" tone="muted" style={{ flex: 1 }}>{fmt(status === 'shipped' ? t.account.shippedOn : t.account.shipsOn, { date: formatDayMonth(dateOnly(shipDate), locale) })}</Text>
      </View>
    ) : null}
    </View>
  );
}
