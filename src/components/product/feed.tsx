import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { ProductCard } from '@/components/product/product-card';
import { useI18n } from '@/i18n';
import { fmt } from '@/i18n/config';
import { loadFeed, track, trackImpression, type FeedItem } from '@/lib/activity';
import { PAGE_SIZE } from '@/lib/constants';
import { listProducts } from '@/lib/queries';
import { useStore } from '@/providers/store';

/**
 * Infinite "For you" feed. Pages come from for_you_feed(); if that isn't available yet (migration 0012 not
 * applied) it falls back to the most popular products so the screen still works.
 */
export function useFeed() {
  const { user, activeLines, wishlist, audience } = useStore();
  const audienceRef = useRef(audience);
  // Runs before the reload effect below, so a reload after switching account type uses the new audience.
  useEffect(() => { audienceRef.current = audience; }, [audience]);
  const [items, setItems] = useState<FeedItem[]>([]);
  const [status, setStatus] = useState<'loading' | 'idle' | 'done' | 'error'>('loading');
  const itemsRef = useRef<FeedItem[]>([]);
  const busy = useRef(false);
  const done = useRef(false);
  const fallbackPage = useRef<number | null>(null);
  const seed = useRef('');
  const hot = useRef<string[]>([]);
  useEffect(() => { hot.current = [...activeLines.map((l) => l.productId), ...wishlist]; }, [activeLines, wishlist]);

  const load = useCallback(async (reset = false) => {
    if (busy.current || (!reset && done.current)) return;
    busy.current = true;
    if (reset) { seed.current = String(Date.now()); done.current = false; fallbackPage.current = null; }
    setStatus('loading');
    const have = reset ? [] : itemsRef.current;
    try {
      let next: FeedItem[] | null = null;
      if (fallbackPage.current == null) {
        try {
          next = await loadFeed({ exclude: have.map((i) => i.product.id), hot: hot.current, seed: seed.current, audience: audienceRef.current });
          if (next.length < 20) done.current = true;
        } catch {
          fallbackPage.current = 1;
        }
      }
      if (next == null) {
        const page = fallbackPage.current!;
        const res = await listProducts({ sort: 'popular' }, page, audienceRef.current);
        fallbackPage.current = page + 1;
        if (page * PAGE_SIZE >= res.total) done.current = true;
        const ids = new Set(have.map((i) => i.product.id));
        next = res.items.filter((p) => !ids.has(p.id)).map((product) => ({ product, reason: 'explore' as const, anchorName: null }));
      }
      itemsRef.current = [...have, ...next];
      setItems(itemsRef.current);
      setStatus(done.current ? 'done' : 'idle');
    } catch {
      setStatus('error');
    } finally {
      busy.current = false;
    }
  }, []);

  // Start again when the shopper signs in or out (their history changes) or switches personal/business.
  useEffect(() => { load(true); }, [user?.id, audience, load]);

  return { items, status, more: () => load(false), refresh: () => load(true) };
}

/** Logs which feed cards were actually on screen (FlatList onViewableItemsChanged). */
export function onFeedViewable({ viewableItems }: { viewableItems: { item: unknown; isViewable: boolean }[] }) {
  for (const v of viewableItems) {
    const it = v.item as FeedItem | undefined;
    if (v.isViewable && it?.product) trackImpression(it.product.id, it.reason);
  }
}
export const FEED_VIEWABILITY = { itemVisiblePercentThreshold: 60, minimumViewTime: 600 };

export const FeedCard = memo(function FeedCard({ item, width }: { item: FeedItem; width: number }) {
  const { a } = useI18n();
  const label = a.feed.reasons[item.reason];
  const note = !label || (label.includes('{name}') && !item.anchorName) ? null : fmt(label, { name: item.anchorName ?? '' });
  const onOpen = useCallback(() => track({ kind: 'click', product_id: item.product.id, reason: item.reason }), [item]);
  return <ProductCard product={item.product} width={width} note={note} onOpen={onOpen} />;
});
