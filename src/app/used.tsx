import { useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { EmptyState, Text } from '@/components/ui';
import { ProductCard } from '@/components/product/product-card';
import { useI18n } from '@/i18n';
import { SUMMARY_SELECT, toSummary } from '@/lib/queries';
import { supabase } from '@/lib/supabase';
import { useAsync } from '@/lib/use-async';
import { useTheme } from '@/theme';

const GRADES = ['like_new', 'very_good', 'good', 'fair'] as const;

/** Used goods (website 0030): inspected second-hand items with a condition report. Empty before that migration. */
export default function Used() {
  const { a } = useI18n();
  const u = a.x.used;
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [grade, setGrade] = useState<string | null>(null);
  const data = useAsync(async () => {
    let q = supabase.from('products').select(`${SUMMARY_SELECT}, used_condition`).eq('is_active', true).eq('is_used', true).order('created_at', { ascending: false }).limit(60);
    if (grade) q = q.eq('used_condition', grade);
    const { data: rows, error } = await q;
    return error ? [] : (rows ?? []).map((r) => ({ product: toSummary(r), grade: (r as { used_condition?: string }).used_condition ?? null }));
  }, [grade]);
  const cardW = (width - 44) / 2;

  return (
    <FlatList
      data={data.data ?? []}
      keyExtractor={(r) => r.product.id}
      numColumns={2}
      columnWrapperStyle={{ gap: 12, paddingHorizontal: 16 }}
      contentContainerStyle={{ gap: 22, paddingBottom: 24 }}
      ListHeaderComponent={
        <View style={{ padding: 16, gap: 12 }}>
          <Text tone="muted">{u.intro}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {[null, ...GRADES].map((g) => {
              const on = grade === g;
              return (
                <Pressable key={g ?? 'all'} onPress={() => setGrade(g)} style={[styles.chip, { borderColor: on ? colors.foreground : colors.border, backgroundColor: on ? colors.foreground : 'transparent' }]}>
                  <Text variant="small" style={{ color: on ? colors.background : colors.foreground, fontWeight: '600' }}>{g ? u.grades[g] : u.all}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {grade && <Text variant="small" tone="muted">{u.gradeHelp[grade]}</Text>}
        </View>
      }
      renderItem={({ item }) => <ProductCard product={item.product} width={cardW} note={`${u.badge}${item.grade ? ` · ${u.grades[item.grade]}` : ''}`} />}
      ListEmptyComponent={data.loading ? null : <EmptyState icon="refresh-cw" title={u.empty} description={u.emptyDesc} />}
    />
  );
}

const styles = StyleSheet.create({ chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 } });
