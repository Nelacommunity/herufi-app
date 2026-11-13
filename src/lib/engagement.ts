import { supabase } from '@/lib/supabase';
import { SITE } from '@/lib/constants';

/**
 * Group buying, daily check-in rewards and the notifications inbox (migration 0013).
 * Read helpers return null / [] when the database doesn't have them yet, so screens can simply hide.
 */

export type CheckinStatus = {
  enabled: boolean; signed_in: boolean; checked_today?: boolean; streak?: number; cycle: number; progress?: number;
  reward_type: 'percentage' | 'fixed'; reward_value: number; min_subtotal: number;
  reward?: { code: string; type: 'percentage' | 'fixed'; value: number; min_subtotal: number; expires_at: string } | null;
};

export type GroupInfo = {
  code: string; status: 'open' | 'complete' | 'expired'; size: number; joined: number; hours: number;
  members: { initial: string; leader: boolean; me: boolean }[];
  expires_at: string; completed_at: string | null; price_until: string | null; unit_price: number;
  am_member: boolean; used: boolean; can_buy: boolean;
  product: { id: string; slug: string; name: string; brand: string; price: number; image: string | null; in_stock: boolean } | null;
};

export type RewardCode = { id: string; code: string; type: 'percentage' | 'fixed'; value: number; min_subtotal: number; expires_at: string | null; used_count: number; usage_limit: number | null; expired: boolean };

export type Notice = { id: number; kind: string; product_id: string | null; data: Record<string, unknown>; read_at: string | null; created_at: string };

/** Error codes raised by the group RPCs (see 0013_engagement.sql). */
export const errorCode = (e: unknown) =>
  ['AUTH_REQUIRED', 'SUSPENDED', 'NO_GROUP_PRICE', 'OUT_OF_STOCK', 'TOO_MANY', 'NOT_FOUND', 'EXPIRED', 'FULL']
    .find((c) => (e as { message?: string })?.message?.includes(c)) ?? 'generic';

const normGroup = (g: GroupInfo | null) => g && ({
  ...g, unit_price: Number(g.unit_price), product: g.product ? { ...g.product, price: Number(g.product.price) } : null,
});

export async function getCheckin(): Promise<CheckinStatus | null> {
  const { data, error } = await supabase.rpc('checkin_status');
  return error || !data ? null : (data as CheckinStatus);
}

export async function checkIn(): Promise<CheckinStatus> {
  const { data, error } = await supabase.rpc('daily_checkin');
  if (error) throw error;
  return data as CheckinStatus;
}

export async function getGroup(code: string): Promise<GroupInfo | null> {
  const { data, error } = await supabase.rpc('group_info', { p_code: code });
  if (error) throw error;
  return normGroup(data as GroupInfo | null);
}

export async function startGroup(productId: string): Promise<GroupInfo> {
  const { data, error } = await supabase.rpc('start_group', { p_product: productId });
  if (error) throw error;
  return normGroup(data as GroupInfo)!;
}

export async function joinGroup(code: string): Promise<GroupInfo> {
  const { data, error } = await supabase.rpc('join_group', { p_code: code });
  if (error) throw error;
  void flushPushes();
  return normGroup(data as GroupInfo)!;
}

export async function myGroups(): Promise<GroupInfo[]> {
  const { data, error } = await supabase.rpc('my_groups');
  return error ? [] : ((data ?? []) as GroupInfo[]).map((g) => normGroup(g)!);
}

/** A product's group deal, or null (also when the database has no group buying yet). */
export async function getGroupDeal(productId: string): Promise<{ price: number; size: number; hours: number } | null> {
  const [{ data, error }, settings] = await Promise.all([
    supabase.from('products').select('group_price, group_size').eq('id', productId).maybeSingle(),
    supabase.from('engagement_settings').select('group_hours').maybeSingle(),
  ]);
  if (error || data?.group_price == null) return null;
  return { price: Number(data.group_price), size: Number(data.group_size), hours: Number(settings.data?.group_hours ?? 24) };
}

export async function myCodes(userId: string): Promise<RewardCode[]> {
  const { data, error } = await supabase.from('coupons')
    .select('id, code, type, value, min_subtotal, expires_at, used_count, usage_limit')
    .eq('owner_user_id', userId).order('created_at', { ascending: false }).limit(50);
  const now = Date.now();
  return error ? [] : (data ?? []).map((c) => ({
    ...c, value: Number(c.value), min_subtotal: Number(c.min_subtotal), expired: c.expires_at != null && new Date(c.expires_at).getTime() < now,
  }) as RewardCode);
}

export async function listNotices(): Promise<Notice[]> {
  const { data, error } = await supabase.from('notifications')
    .select('id, kind, product_id, data, read_at, created_at').order('created_at', { ascending: false }).limit(100);
  return error ? [] : (data as Notice[]);
}

export async function unreadCount(): Promise<number> {
  const { count, error } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
  return error ? 0 : count ?? 0;
}

export async function markAllRead() {
  await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
}

/** Asks the website to push anything just queued (e.g. "someone joined your group"). Best effort. */
export async function flushPushes() {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) await fetch(`${SITE.url}/api/notifications/push`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  } catch {
    /* sent on the next run */
  }
}

/** Where a notification leads inside the app. */
export function noticeHref(n: Pick<Notice, 'kind' | 'data'>): string {
  if (n.kind === 'group_joined' || n.kind === 'group_complete') return `/group/${n.data.code}`;
  if (n.kind === 'checkin_reward') return '/account/rewards';
  return n.data.slug ? `/product/${n.data.slug}` : '/notifications';
}
