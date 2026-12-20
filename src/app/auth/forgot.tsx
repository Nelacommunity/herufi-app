import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Button, Input, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { fmt } from '@/i18n/config';
import { authRedirect } from '@/lib/auth';
import { isTzMobile } from '@/lib/constants';
import { PHONE_AUTH, toE164 } from '@/lib/phone';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme';
import { Turnstile, turnstileRequired, type TurnstileHandle } from '@/components/turnstile';

/** Forgot password: a reset link by email, or (phone accounts) an SMS code and then a new password. */
export default function Forgot() {
  const { colors } = useTheme();
  const { t, a, locale } = useI18n();
  const au = t.auth;
  const pa = a.x.phoneAuth;
  const params = useLocalSearchParams<{ by?: string }>();
  const [by, setBy] = useState<'email' | 'phone'>(PHONE_AUTH && params.by === 'phone' ? 'phone' : 'email');
  const [captcha, setCaptcha] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState<'form' | 'sent' | 'code' | 'password'>('form');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    setBusy(true);
    if (by === 'phone') {
      if (!isTzMobile(phone)) { setBusy(false); setError(pa.badPhone); return; }
      // Only existing accounts get a code; the answer looks the same either way.
      const { error: e } = await supabase.auth.signInWithOtp({ phone: toE164(phone), options: { shouldCreateUser: false, captchaToken: captcha ?? undefined } });
      setBusy(false);
      turnstile.current?.reset();
      if (e && /rate|too many|seconds/i.test(e.message)) { setError(au.errors.rate); return; }
      setStep('code');
      return;
    }
    await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: authRedirect('/auth/reset'), captchaToken: captcha ?? undefined });
    setBusy(false);
    turnstile.current?.reset();
    setStep('sent'); // same message either way, so the form can't be used to discover accounts
  }

  async function verify() {
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.auth.verifyOtp({ phone: toE164(phone), token: code.trim(), type: 'sms' });
    setBusy(false);
    if (e) { setError(pa.badCode); return; }
    setStep('password');
  }

  async function save() {
    if (password.length < 8) { setError(au.errors.short); return; }
    setBusy(true);
    const { error: e } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (e) { setError(e.message); return; }
    router.replace('/account');
  }

  return (
    <View style={{ flex: 1, padding: 24, gap: 16, backgroundColor: colors.background }}>
      {step === 'sent' ? (
        <View style={{ alignItems: 'center', gap: 12, paddingTop: 40 }}>
          <Feather name="mail" size={40} color={colors.accent} />
          <Text variant="title">{au.checkEmail}</Text>
          <Text tone="muted" style={{ textAlign: 'center' }}>{fmt(au.ifExists, { email })}</Text>
          <Button title={au.backToSignIn} onPress={() => router.back()} style={{ marginTop: 12 }} />
        </View>
      ) : step === 'code' ? (
        <>
          <Text variant="title">{au.forgotTitle}</Text>
          <Text tone="muted">{fmt(pa.resetSent, { phone })}</Text>
          <Input label={a.code} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" />
          {error && <Text tone="sale">{error}</Text>}
          <Button size="lg" title={pa.verify} loading={busy} disabled={code.length < 6} onPress={verify} />
          <Button variant="ghost" title={pa.change} onPress={() => { setStep('form'); setCode(''); }} />
        </>
      ) : step === 'password' ? (
        <>
          <Text variant="title">{pa.newPassword}</Text>
          <Input label={pa.newPassword} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" hint={au.passwordHint} />
          {error && <Text tone="sale">{error}</Text>}
          <Button size="lg" title={pa.savePassword} loading={busy} onPress={save} />
        </>
      ) : (
        <>
          <Text variant="title">{au.forgotTitle}</Text>
          <Text tone="muted">{au.forgotDesc}</Text>
          {PHONE_AUTH && (
            <View style={{ flexDirection: 'row', padding: 4, borderRadius: 999, backgroundColor: colors.surface2 }}>
              {(['email', 'phone'] as const).map((m) => (
                <Pressable key={m} onPress={() => { setBy(m); setError(null); }} style={{ flex: 1, height: 40, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: by === m ? colors.surface : 'transparent' }}>
                  <Text variant="label">{m === 'email' ? pa.useEmail : pa.resetByPhone}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {by === 'phone'
            ? <Input label={pa.number} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" placeholder="07XX XXX XXX" />
            : <Input label={au.email} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />}
          <Turnstile ref={turnstile} onToken={setCaptcha} language={locale} />
          {error && <Text tone="sale">{error}</Text>}
          <Button size="lg" title={by === 'phone' ? pa.send : au.sendLink} loading={busy} disabled={(by === 'phone' ? !phone : !email) || (turnstileRequired && !captcha)} onPress={submit} />
        </>
      )}
    </View>
  );
}
