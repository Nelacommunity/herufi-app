import type { DeliveryMethod, Quote, ShippingOption } from '@/lib/types';
import { formatDayMonth } from '@/lib/format';

 
export function normalizeOptions(raw: any[] | null | undefined): ShippingOption[] {
  return (raw ?? []).map((o) => ({
    method: o.method,
    available: Boolean(o.available),
    blocked_by: o.blocked_by ?? [],
    price: Number(o.price),
    list_price: Number(o.list_price ?? o.price),
    free: Boolean(o.free),
    chargeable: Number(o.chargeable),
    unit: o.unit,
    rate: Number(o.rate),
    min_charge: Number(o.min_charge),
    free_over: o.free_over == null ? null : Number(o.free_over),
    free_max_kg: o.free_max_kg == null ? null : Number(o.free_max_kg),
    free_max_cbm: o.free_max_cbm == null ? null : Number(o.free_max_cbm),
    eta_min: Number(o.eta_min),
    eta_max: Number(o.eta_max),
    weight_kg: Number(o.weight_kg),
    volume_cbm: Number(o.volume_cbm),
  }));
}

export function normalizeQuote(q: any): Quote {
  return {
    ...q,
    subtotal: Number(q.subtotal), discount: Number(q.discount), shipping: Number(q.shipping), tax: Number(q.tax), total: Number(q.total),
    shipping_available: q.shipping_available ?? true,
    shipping_options: normalizeOptions(q.shipping_options),
  };
}
 

/** The preferred method if available, otherwise the first available one. */
export function resolveMethod(options: ShippingOption[], preferred: DeliveryMethod): DeliveryMethod {
  if (!options.length) return preferred;
  if (options.some((o) => o.method === preferred && o.available)) return preferred;
  return options.find((o) => o.available)?.method ?? preferred;
}

/** Re-price a quote for another method locally (VAT is on goods only); place_order recomputes server-side. */
export function quoteFor(quote: Quote, method: DeliveryMethod): Quote {
  if (!quote.shipping_options.length) return quote;
  const option = quote.shipping_options.find((o) => o.method === method);
  const shipping = option?.price ?? quote.shipping;
  return {
    ...quote,
    delivery_method: method,
    shipping,
    shipping_list: option?.list_price ?? shipping,
    shipping_available: option?.available ?? false,
    total: quote.subtotal - quote.discount + quote.tax + shipping,
  };
}

/** Arrival range, counted from `from` (defaults to today). */
export function etaRange(min: number, max: number, locale: 'en' | 'sw', from = new Date()) {
  const add = (n: number) => { const d = new Date(from); d.setDate(d.getDate() + n); return d; };
  return `${formatDayMonth(add(min), locale)} – ${formatDayMonth(add(max), locale)}`;
}

// Consolidated shipping batches (same rule as the website and next_ship_date() in SQL): goods leave China on the
// 14th and 28th; an order joins a batch only if placed at least 12 days before it. Dates are Tanzania time (UTC+3).
export const SHIP_DAYS = [14, 28];
export const SHIP_CUTOFF_DAYS = 12;

/** Today in Tanzania as [year, monthIndex, day]. East Africa Time has no daylight saving. */
function eatToday(at: Date): [number, number, number] {
  const d = new Date(at.getTime() + 3 * 3600_000);
  return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()];
}
const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

/** The batch an order placed now ships with (YYYY-MM-DD). */
export function nextShipDate(at = new Date()) {
  const [y, m, d] = eatToday(at);
  const today = Date.UTC(y, m, d);
  for (let i = 0; i < 3; i++) {
    for (const day of SHIP_DAYS) {
      const batch = Date.UTC(y, m + i, day);
      if (today <= batch - SHIP_CUTOFF_DAYS * 864e5) return iso(y, m + i, day);
    }
  }
  return iso(y, m + 1, SHIP_DAYS[0]);
}

/** Last day an order can be placed to make the batch on `shipDate`. */
export function shipCutoff(shipDate: string) {
  return new Date(Date.parse(shipDate) - SHIP_CUTOFF_DAYS * 864e5).toISOString().slice(0, 10);
}

/** A YYYY-MM-DD date as a local Date at noon (safe for day/month formatting in any timezone). */
export function dateOnly(date: string) {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}
