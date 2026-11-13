import { AppState } from 'react-native';
import { supabase } from '@/lib/supabase';
import { fetchProductsByIds } from '@/lib/queries';
import { readJSON, writeJSON } from '@/lib/storage';
import type { ProductSummary, Audience } from '@/lib/types';

/**
 * Shopping activity for the personalised "For you" feed (migration 0012).
 * Events are queued and sent in small batches; nothing is sent when the shopper turns personalisation off.
 */
const DEVICE_KEY = 'herufi:device:v1';
const PERSONALISE_KEY = 'herufi:personalise';

export type FeedReason = 'similar' | 'viewed' | 'again' | 'search' | 'category' | 'deal' | 'new' | 'popular' | 'explore';
export type FeedItem = { product: ProductSummary; reason: FeedReason; anchorName: string | null };
type Event = { kind: 'view' | 'dwell' | 'click' | 'impression' | 'search'; product_id?: string; query?: string; reason?: string; weight?: number };

export function deviceId(): string {
  let id = readJSON<string | null>(DEVICE_KEY, null);
  if (!id) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    id = Array.from({ length: 32 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    writeJSON(DEVICE_KEY, id);
  }
  return id;
}

export const personalised = () => readJSON<boolean>(PERSONALISE_KEY, true);
export function setPersonalised(on: boolean) {
  writeJSON(PERSONALISE_KEY, on);
  if (!on) queue.length = 0;
}

const queue: Event[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

export function track(event: Event) {
  if (!personalised()) return;
  queue.push(event);
  if (queue.length >= 25) flush();
  else if (!timer) timer = setTimeout(flush, 4000);
}

export function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!queue.length) return;
  const batch = queue.splice(0, 50);
  supabase.rpc('track_events', { p_device: deviceId(), p_events: batch }).then(() => {}, () => {});
}

AppState.addEventListener('change', (s) => { if (s !== 'active') flush(); });

/** Impressions are logged once per product per app session. */
const seen = new Set<string>();
export function trackImpression(productId: string, reason: string) {
  if (seen.has(productId)) return;
  seen.add(productId);
  track({ kind: 'impression', product_id: productId, reason });
}

export async function claimDevice() {
  flush();
  await supabase.rpc('claim_device_activity', { p_device: deviceId() });
}

export async function clearActivity() {
  queue.length = 0;
  seen.clear();
  await supabase.rpc('clear_my_activity', { p_device: deviceId() });
}

/**
 * One page of the feed. `hot` = bag and saved items on this device; `anchor` = the product on screen.
 * Throws if the feed function isn't available (migration not applied), so callers can fall back.
 */
export async function loadFeed(opts: { exclude?: string[]; hot?: string[]; anchor?: string; seed: string; limit?: number; audience?: Audience }): Promise<FeedItem[]> {
  flush();
  const { data, error } = await supabase.rpc('for_you_feed', {
    p_device: personalised() ? deviceId() : null,
    p_limit: opts.limit ?? 20,
    p_exclude: opts.exclude ?? [],
    p_hot: personalised() ? (opts.hot ?? []).slice(0, 40) : [],
    p_anchor: opts.anchor ?? null,
    p_seed: opts.seed,
  });
  if (error) throw error;
  const rows = (data ?? []) as { id: string; reason: FeedReason; anchor_name: string | null }[];
  // Only products this shopper can buy, priced for them (retail or wholesale).
  const products = await fetchProductsByIds(rows.map((r) => r.id), opts.audience ?? 'retail');
  const byId = new Map(rows.map((r) => [r.id, r]));
  return products.map((product) => ({ product, reason: byId.get(product.id)!.reason, anchorName: byId.get(product.id)!.anchor_name }));
}
