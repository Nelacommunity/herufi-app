/** Phone accounts (Supabase phone + password; SMS codes go through the website's Send SMS hook to Acyrx Notify). */
export const PHONE_AUTH = process.env.EXPO_PUBLIC_PHONE_AUTH_ENABLED === 'true';

/** 0754 123 456 → +255754123456 (Supabase stores phones in E.164). */
export function toE164(raw: string) {
  const d = raw.replace(/\D/g, '');
  return `+255${d.startsWith('255') ? d.slice(3) : d.replace(/^0/, '')}`;
}
