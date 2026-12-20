import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Pressable as Tab, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Button, Input, Logo, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { fmt } from '@/i18n/config';
import { authRedirect, friendlyAuthError } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { AccountTypePicker } from '@/components/shop/account-type-picker';
import type { AccountType } from '@/lib/types';
import { useTheme } from '@/theme';
import { Turnstile, turnstileRequired, type TurnstileHandle } from '@/components/turnstile';
import { isTzMobile } from '@/lib/constants';
import { PHONE_AUTH, toE164 } from '@/lib/phone';

export default function SignUp() {
  const { colors } = useTheme();
  const { t, a, locale } = useI18n();
  const au = t.auth;
  const pa = a.x.phoneAuth;
  const [by, setBy] = useState<'email' | 'phone'>('email');
  const [phone, setPhone] = useState('');
  const [codeStep, setCodeStep] = useState(false);
  const [code, setCode] = useState('');
  const [captcha, setCaptcha] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);
  const params = useLocalSearchParams<{ type?: string }>();
  const [accountType, setAccountType] = useState<AccountType>(params.type === 'business' ? 'business' : 'personal');
  const [businessName, setBusinessName] = useState('');
  const [tin, setTin] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit() {
    setError(null);
    if (password.length < 8) return setError(au.errors.short);
    setBusy(true);
    // The database creates the profile from this metadata (handle_new_user, 0015).
    const business = accountType === 'business' ? { account_type: 'business', business_name: businessName.trim(), business_tin: tin.trim() || undefined } : { account_type: 'personal' };
    if (by === 'phone') {
      if (!isTzMobile(phone)) { setBusy(false); return setError(pa.badPhone); }
      // Phone + password; Supabase texts a code to confirm the number (sent by the website's SMS hook).
      const { data, error: e } = await supabase.auth.signUp({ phone: toE164(phone), password, options: { data: { full_name: name.trim(), locale }, captchaToken: captcha ?? undefined } });
      setBusy(false);
      turnstile.current?.reset();
      if (e) return setError(/already|exists/i.test(e.message) ? pa.exists : friendlyAuthError(e.message, au.errors));
      if (data.session) router.replace('/account');
      else setCodeStep(true);
      return;
    }
    const { data, error: e } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { full_name: name.trim(), ...business }, emailRedirectTo: authRedirect(), captchaToken: captcha ?? undefined } });
    setBusy(false);
    turnstile.current?.reset();
    if (e) return setError(friendlyAuthError(e.message, au.errors));
    if (data.session) router.replace('/account');
    else setSent(true);
  }

  async function verifyPhone() {
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.auth.verifyOtp({ phone: toE164(phone), token: code.trim(), type: 'sms' });
    setBusy(false);
    if (e) return setError(pa.badCode);
    router.replace('/account');
  }

  if (codeStep) {
    return (
      <View style={{ flex: 1, padding: 24, gap: 14, backgroundColor: colors.background }}>
        <Text variant="title">{pa.confirmTitle}</Text>
        <Text tone="muted">{fmt(pa.sent, { phone })}</Text>
        <Input label={a.code} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" />
        {error && <Text tone="sale">{error}</Text>}
        <Button size="lg" title={pa.verify} loading={busy} disabled={code.length < 6} onPress={verifyPhone} />
        <Button variant="ghost" title={pa.resend} onPress={async () => { const { error: e } = await supabase.auth.resend({ type: 'sms', phone: toE164(phone) }); setError(e ? pa.failed : null); }} />
        <Button variant="ghost" title={pa.change} onPress={() => { setCodeStep(false); setCode(''); }} />
      </View>
    );
  }

  if (sent) {
    return (
      <View style={{ flex: 1, padding: 24, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: colors.background }}>
        <Feather name="mail" size={40} color={colors.accent} />
        <Text variant="title">{au.checkInbox}</Text>
        <Text tone="muted" style={{ textAlign: 'center' }}>{fmt(au.sentConfirm, { email })}</Text>
        <Button title={au.signIn} onPress={() => router.replace('/auth/sign-in')} style={{ marginTop: 12 }} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 24, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Logo size={26} />
        <View style={{ gap: 6 }}><Text variant="title">{au.createTitle}</Text><Text tone="muted">{au.createDesc}</Text></View>
        {PHONE_AUTH && (
          <View style={{ flexDirection: 'row', padding: 4, borderRadius: 999, backgroundColor: colors.surface2 }}>
            {(['email', 'phone'] as const).map((m) => (
              <Tab key={m} onPress={() => { setBy(m); setError(null); }} style={{ flex: 1, height: 40, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: by === m ? colors.surface : 'transparent' }}>
                <Text variant="label">{m === 'email' ? pa.useEmail : pa.usePhone}</Text>
              </Tab>
            ))}
          </View>
        )}
        {by === 'email' && <AccountTypePicker value={accountType} onChange={setAccountType} />}
        <Input label={au.fullName} value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
        {by === 'email' && accountType === 'business' && (
          <>
            <Input label={au.businessName} value={businessName} onChangeText={setBusinessName} autoComplete="organization" textContentType="organizationName" maxLength={120} />
            <Input label={`${au.businessTin} (${t.common.optional})`} value={tin} onChangeText={setTin} keyboardType="number-pad" maxLength={40} hint={au.businessTinHint} />
          </>
        )}
        {by === 'phone'
          ? <Input label={pa.number} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="07XX XXX XXX" hint={pa.hint} />
          : <Input label={au.email} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />}
        <Input label={au.password} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" hint={au.passwordHint} />
        {error && <Text tone="sale">{error}</Text>}
        <Turnstile ref={turnstile} onToken={setCaptcha} language={locale} />
        <Button size="lg" title={au.createAccount} loading={busy} disabled={!name || (by === 'phone' ? !phone : !email) || !password || (by === 'email' && accountType === 'business' && businessName.trim().length < 2) || (turnstileRequired && !captcha)} onPress={submit} />
        <Text variant="small" tone="subtle" style={{ textAlign: 'center' }}>{au.agree.replace('{terms}', au.terms).replace('{privacy}', au.privacy)}</Text>
        <Pressable onPress={() => router.replace('/auth/sign-in')} style={{ alignItems: 'center' }}>
          <Text tone="muted">{au.haveAccount} <Text style={{ fontWeight: '700', textDecorationLine: 'underline' }}>{au.signIn}</Text></Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
