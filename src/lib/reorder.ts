import { fetchProductsByIds } from '@/lib/queries';
import type { ProductSummary, ProductVariant } from '@/lib/types';

/** Something to put back in the bag: a past order line (variant by label) or a saved-bag line (variant by id). */
export type BagItem = { product_id: string | null; variant_id?: string | null; variant_label?: string | null; quantity: number };

/**
 * Adds stored items (a past order, a saved bag) to the bag at today's prices and stock, using the store's
 * addToCart. Products no longer sold, or whose option no longer exists, are skipped and counted.
 */
export async function addItemsToBag(
  items: BagItem[],
  addToCart: (p: ProductSummary, v: ProductVariant | null, qty: number, opts?: { silent?: boolean }) => boolean,
): Promise<{ added: number; skipped: number }> {
  const ids = [...new Set(items.map((i) => i.product_id).filter(Boolean))] as string[];
  const products = new Map((await fetchProductsByIds(ids)).map((p) => [p.id, p]));
  let added = 0;
  for (const item of items) {
    const p = item.product_id ? products.get(item.product_id) : undefined;
    if (!p) continue;
    const variant = item.variant_id
      ? p.variants.find((v) => v.id === item.variant_id) ?? null
      : item.variant_label ? p.variants.find((v) => `${v.name}: ${v.value}` === item.variant_label) ?? null : null;
    if ((item.variant_id || item.variant_label) && !variant) continue;
    if (!item.variant_id && !item.variant_label && p.variants.length) continue; // must choose an option
    if (addToCart(p, variant, item.quantity, { silent: true })) added++;
  }
  return { added, skipped: items.length - added };
}
