import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { Button, Input, Sheet, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { isTzMobile, TZ_REGIONS } from '@/lib/constants';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/providers/store';
import { radius, useTheme } from '@/theme';

/** +255 754 123 456, the format the website stores (same as its formatTzPhone). */
function formatTzPhone(raw: string) {
  const d = raw.replace(/\D/g, '');
  const local = d.startsWith('255') ? d.slice(3) : d.replace(/^0/, '');
  return `+255 ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
}

/**
 * Required once after signing in (email link, password or Google), like the website's /welcome: the customer's
 * phone number and where they live. Saves the phone on the profile, the address as the default delivery
 * address, and the "onboarded" flag the website also reads, so neither asks again.
 */
export default function CompleteProfile() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { a, locale } = useI18n();
  const p = a.x.profile;
  const { user, refreshUser, signOut } = useStore();
  // Signed in with a phone number: start from it (already verified by the SMS code).
  const [f, setF] = useState({ name: user?.name ?? '', phone: user?.phone ? `0${user.phone.replace(/^\+?255/, '')}` : '', region: 'Dar es Salaam', city: '', area: '', landmark: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [regionOpen, setRegionOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [marketing, setMarketing] = useState(false);

  if (!user) return <Redirect href="/" />;
  if (user.onboarded) return <Redirect href="/" />;
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });

  async function save() {
    const e: Record<string, string> = {};
    if (f.name.trim().length < 2) e.name = p.errors.name;
    if (!isTzMobile(f.phone)) e.phone = p.errors.phone;
    if (f.city.trim().length < 2) e.city = p.errors.city;
    if (f.area.trim().length < 3) e.area = p.errors.area;
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    setFailed(null);
    try {
      const full_name = f.name.trim();
      const phone = formatTzPhone(f.phone);
      const { error: pe } = await supabase.from('profiles').update({ full_name, phone, ...(marketing ? { marketing_opt_in: true } : {}) }).eq('user_id', user!.id);
      if (pe) throw pe;
      const address = { full_name, phone, line1: f.area.trim(), line2: f.landmark.trim() || null, city: f.city.trim(), region: f.region, country: 'TZ', postal_code: '' };
      const { data: existing } = await supabase.from('addresses').select('id').eq('user_id', user!.id).order('is_default', { ascending: false }).order('created_at').limit(1).maybeSingle();
      const { error: ae } = existing
        ? await supabase.from('addresses').update(address).eq('id', existing.id)
        : await supabase.from('addresses').insert({ ...address, user_id: user!.id, label: locale === 'sw' ? 'Nyumbani' : 'Home', is_default: true });
      if (ae) throw ae;
      const { error: me } = await supabase.auth.updateUser({ data: { full_name, onboarded: true } });
      if (me) throw me;
      await supabase.auth.refreshSession();
      await refreshUser();
      router.replace('/');
    } catch {
      setFailed(p.errors.save);
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View style={[styles.icon, { backgroundColor: colors.surface2 }]}><Feather name="phone" size={22} color={colors.foreground} /></View>
        <Text variant="title">{p.title}</Text>
        <Text tone="muted">{p.desc}</Text>
        <Input label={p.name} value={f.name} onChangeText={set('name')} autoComplete="name" error={errors.name} />
        <Input label={p.phone} value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" placeholder="07XX XXX XXX" error={errors.phone} hint={p.phoneHint} />
        <View style={{ gap: 6 }}>
          <Text variant="label">{p.region}</Text>
          <Pressable onPress={() => setRegionOpen(true)} style={[styles.select, { borderColor: colors.borderStrong, backgroundColor: colors.surface }]}>
            <Text>{f.region}</Text><Feather name="chevron-down" size={18} color={colors.muted} />
          </Pressable>
        </View>
        <Input label={p.city} value={f.city} onChangeText={set('city')} error={errors.city} />
        <Input label={p.area} value={f.area} onChangeText={set('area')} placeholder={p.areaPlaceholder} error={errors.area} />
        <Input label={p.landmark} value={f.landmark} onChangeText={set('landmark')} placeholder={p.landmarkPlaceholder} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Switch value={marketing} onValueChange={setMarketing} />
          <Text variant="small" style={{ flex: 1 }}>{p.marketing}</Text>
        </View>
        {failed && <Text tone="sale">{failed}</Text>}
        <Button size="lg" title={p.submit} loading={saving} onPress={save} />
        <Pressable onPress={async () => { await signOut(); router.replace('/'); }} hitSlop={8} style={{ alignSelf: 'center' }}>
          <Text variant="small" tone="muted" style={{ textDecorationLine: 'underline' }}>{p.notYou}</Text>
        </Pressable>
      </ScrollView>
      <Sheet visible={regionOpen} onClose={() => setRegionOpen(false)} title={p.region}>
        <ScrollView contentContainerStyle={{ padding: 8 }}>
          {TZ_REGIONS.map((r) => (
            <Pressable key={r} onPress={() => { setF({ ...f, region: r }); setRegionOpen(false); }} style={[styles.region, f.region === r && { backgroundColor: colors.surface2 }]}>
              <Text style={{ fontWeight: f.region === r ? '700' : '400' }}>{r}</Text>
              {f.region === r && <Feather name="check" size={18} color={colors.foreground} />}
            </Pressable>
          ))}
        </ScrollView>
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  icon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  select: { height: 50, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  region: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, borderRadius: radius.md },
});
