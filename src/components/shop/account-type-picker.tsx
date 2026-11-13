import { Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import type { AccountType } from '@/lib/types';
import { radius, useTheme } from '@/theme';

/** Personal use (retail prices) or business use (wholesale catalog, bulk). */
export function AccountTypePicker({ value, onChange }: { value: AccountType; onChange: (v: AccountType) => void }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const au = t.auth;
  const options = [
    { type: 'personal' as const, icon: 'user' as const, label: au.personal, desc: au.personalDesc },
    { type: 'business' as const, icon: 'package' as const, label: au.business, desc: au.businessDesc },
  ];
  return (
    <View style={{ gap: 8 }}>
      <Text variant="label">{au.accountType}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }} accessibilityRole="radiogroup">
        {options.map((o) => {
          const on = value === o.type;
          return (
            <Pressable key={o.type} onPress={() => onChange(o.type)} accessibilityRole="radio" accessibilityState={{ selected: on }}
              style={{ flex: 1, gap: 4, padding: 14, borderRadius: radius.lg, borderWidth: on ? 2 : 1, borderColor: on ? colors.foreground : colors.borderStrong, backgroundColor: colors.surface }}>
              <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.foreground : colors.surface2 }}>
                <Feather name={o.icon} size={16} color={on ? colors.background : colors.foreground} />
              </View>
              <Text variant="label" style={{ marginTop: 4 }}>{o.label}</Text>
              <Text variant="small" tone="muted">{o.desc}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
