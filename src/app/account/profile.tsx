import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Feather } from '@expo/vector-icons';
import { Button, Input, Text } from '@/components/ui';
import { RequireUser } from '@/components/shop/require-user';
import { AccountTypePicker } from '@/components/shop/account-type-picker';
import type { AccountType } from '@/lib/types';
import { useI18n } from '@/i18n';
import { initials } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useAsync } from '@/lib/use-async';
import { useStore } from '@/providers/store';
import { useToast } from '@/providers/toast';
import { useTheme } from '@/theme';

type ProfileRow = { full_name: string | null; phone: string | null; avatar_url: string | null };

function Profile() {
  const { user } = useStore();
  const data = useAsync(async () => (await supabase.from('profiles').select('full_name, phone, avatar_url').eq('user_id', user!.id).maybeSingle()).data as ProfileRow | null, [user?.id]);
  if (data.loading) return <ActivityIndicator style={{ marginTop: 40 }} />;
  return <ProfileForm initial={data.data ?? { full_name: user?.name ?? '', phone: '', avatar_url: null }} />;
}

function ProfileForm({ initial }: { initial: ProfileRow }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const ac = t.account;
  const { user, refreshUser } = useStore();
  const toast = useToast();
  const [name, setName] = useState(initial.full_name ?? '');
  const [phone, setPhone] = useState(initial.phone ?? '');
  const [avatar, setAvatar] = useState<string | null>(initial.avatar_url);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  async function pickPhoto() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (res.canceled || !res.assets[0]) return;
    const asset = res.assets[0];
    setUploading(true);
    try {
      const ext = (asset.mimeType ?? 'image/jpeg').split('/')[1] ?? 'jpeg';
      const body = await (await fetch(asset.uri)).arrayBuffer();
      // Avatars live under avatars/<user_id>/… (enforced by storage RLS).
      const path = `${user!.id}/avatar-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('avatars').upload(path, body, { contentType: asset.mimeType ?? 'image/jpeg' });
      if (error) throw error;
      const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
      await supabase.from('profiles').update({ avatar_url: url }).eq('user_id', user!.id);
      setAvatar(url);
      toast({ tone: 'success', title: ac.photoUpdated });
    } catch (e) {
      toast({ tone: 'error', title: ac.uploadFailed, description: (e as Error).message });
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    if (name.trim().length < 2) return toast({ tone: 'error', title: t.checkout.errors.name });
    setBusy(true);
    const { error } = await supabase.from('profiles').update({ full_name: name.trim(), phone: phone.trim() || null }).eq('user_id', user!.id);
    await supabase.auth.updateUser({ data: { full_name: name.trim() } });
    setBusy(false);
    if (error) return toast({ tone: 'error', title: t.errors.generic });
    await refreshUser();
    toast({ tone: 'success', title: ac.profileSaved });
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
      <Pressable onPress={pickPhoto} style={{ alignSelf: 'center', alignItems: 'center', gap: 8 }} accessibilityLabel={ac.changePhotoAria}>
        <View style={[styles.avatar, { backgroundColor: colors.foreground }]}>
          {avatar ? <Image source={avatar} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Text style={{ color: colors.background, fontSize: 30, fontWeight: '700' }}>{initials(name, user?.email)}</Text>}
          <View style={styles.cam}>{uploading ? <ActivityIndicator color="#fff" /> : <Feather name="camera" size={16} color="#fff" />}</View>
        </View>
        <Text variant="label">{ac.changePhoto}</Text>
      </Pressable>
      <Input label={t.checkout.fullName} value={name} onChangeText={setName} autoComplete="name" />
      <Input label={ac.phone} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="07XX XXX XXX" />
      <Input label={t.auth.email} value={user?.email ?? ''} editable={false} hint={ac.emailHint} style={{ opacity: 0.6 }} />
      <Button title={t.common.saveChanges} loading={busy} onPress={save} />
      <AccountTypeSection />
    </ScrollView>
  );
}

/** Personal (retail) ↔ business (wholesale catalog). Prices are enforced in the database. */
function AccountTypeSection() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const ac = t.account;
  const { account, setAccountType } = useStore();
  const toast = useToast();
  const [type, setType] = useState<AccountType>(account.account_type);
  const [businessName, setBusinessName] = useState(account.business_name ?? '');
  const [tin, setTin] = useState(account.business_tin ?? '');
  const [busy, setBusy] = useState(false);
  // Follow the store when the profile loads after this screen.
  const [seen, setSeen] = useState(account);
  if (seen !== account) { setSeen(account); setType(account.account_type); setBusinessName(account.business_name ?? ''); setTin(account.business_tin ?? ''); }

  const changed = type !== account.account_type || (type === 'business' && (businessName !== (account.business_name ?? '') || tin !== (account.business_tin ?? '')));
  async function save() {
    if (type === 'business' && businessName.trim().length < 2) return toast({ tone: 'error', title: t.errors.checkFields });
    setBusy(true);
    const error = await setAccountType({ account_type: type, business_name: businessName, business_tin: tin });
    setBusy(false);
    if (error) return toast({ tone: 'error', title: t.errors.generic, description: error });
    toast({ tone: 'success', title: ac.accountTypeSaved });
  }

  return (
    <View style={{ gap: 12, marginTop: 12, paddingTop: 20, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }}>
      <View style={{ gap: 4 }}>
        <Text variant="h3">{ac.accountTypeTitle}</Text>
        <Text variant="small" tone="muted">{ac.accountTypeDesc}</Text>
      </View>
      <AccountTypePicker value={type} onChange={setType} />
      {type === 'business' && (
        <>
          <Input label={t.auth.businessName} value={businessName} onChangeText={setBusinessName} autoComplete="organization" maxLength={120} />
          <Input label={`${t.auth.businessTin} (${t.common.optional})`} value={tin} onChangeText={setTin} keyboardType="number-pad" maxLength={40} hint={t.auth.businessTinHint} />
        </>
      )}
      {type !== account.account_type && <Text variant="small" tone="muted" style={{ backgroundColor: colors.surface2, padding: 12, borderRadius: 12 }}>{ac.switchNote}</Text>}
      <Button variant="secondary" title={t.common.saveChanges} loading={busy} disabled={!changed} onPress={save} />
    </View>
  );
}

export default function ProfileScreen() {
  return <RequireUser><Profile /></RequireUser>;
}

const styles = StyleSheet.create({
  avatar: { width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  cam: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 30, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
});
