import * as WebBrowser from 'expo-web-browser';
import { supabase } from '@/lib/supabase';
import { SITE } from '@/lib/constants';

/**
 * Calls to the Herufi website for things that need its server: Snippe payments, deposit setup, documents and
 * emails. Secrets stay on the website; the app sends its Supabase session when the customer is signed in.
 */
const base = () => SITE.url.replace(/\/$/, '');

async function post<T>(path: string, body: unknown, withSession = false): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (withSession) {
    const { data } = await supabase.auth.getSession();
    if (data.session?.access_token) headers.Authorization = `Bearer ${data.session.access_token}`;
  }
  try {
    const res = await fetch(`${base()}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
    return (await res.json()) as T;
  } catch {
    return { ok: false, error: 'No connection. Check your internet and try again.' } as T;
  }
}

/** After place_order: language for emails and, if chosen, the deposit plan. Returns what to pay now. */
export const orderSetup = (orderNumber: string, email: string, plan: 'full' | 'deposit', locale: string) =>
  post<{ ok: true; amountDue: number; plan: 'full' | 'deposit' } | { ok: false; error: string }>('/api/app/order-setup', { orderNumber, email, plan, locale });

/** Starts a Snippe payment: a mobile-money prompt, or a card page to open. */
export const startPayment = (input: { orderNumber: string; email: string; kind: 'mobile' | 'card'; phone: string; attemptId: string }) =>
  post<{ ok: true; data: { reference: string; paymentUrl: string | null } } | { ok: false; error: string }>('/api/payments/start', input);

export async function paymentStatus(orderNumber: string, email: string): Promise<'paid' | 'pending' | 'failed'> {
  try {
    const res = await fetch(`${base()}/api/payments/status?order=${encodeURIComponent(orderNumber)}&email=${encodeURIComponent(email)}`);
    const json = (await res.json()) as { status?: 'paid' | 'pending' | 'failed' };
    return json.status ?? 'pending';
  } catch {
    return 'pending';
  }
}

type DocAction = 'invoice-link' | 'quote-link' | 'balance-link' | 'email-invoice' | 'email-quote' | 'create-quote';
export const docs = <T = { ok: boolean; error?: string; url?: string; email?: string; quoteNumber?: string }>(action: DocAction, extra: Record<string, unknown> = {}) =>
  post<T & { ok: boolean; error?: string }>('/api/app/documents', { action, ...extra }, true);

/** Opens a private page (PDF or pay-balance) from the website in the in-app browser. */
export async function openDoc(action: 'invoice-link' | 'quote-link' | 'balance-link', number: string, locale: string): Promise<string | null> {
  const res = await docs(action, { number, locale });
  if (!res.ok || !res.url) return res.error ?? 'Something went wrong.';
  await WebBrowser.openBrowserAsync(res.url);
  return null;
}

/** Short random id per payment attempt (the website keys Snippe idempotency on it). */
export const attemptId = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 36 ** 3).toString(36)}`.slice(-10).padStart(6, '0');
