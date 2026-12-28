"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Store, TriangleAlert } from "lucide-react";
import type { OrderFormInput, OrderFormResult } from "@/lib/actions/orders";
import type { OrderProduct, StoreForOrder } from "@/lib/orders";
import { clampDiscount, netRate, rateForNewStore, splitRate } from "@/lib/discount";
import { formatRs, todayPakistanISO } from "@/lib/format";
import { useToast } from "@/components/toast";
import { DeliveryDateField } from "@/components/delivery-date-field";
import { OrderProductLine } from "@/components/order-product-line";
import { Button } from "@/components/mobile/button";
import { StorePicker, type StoreOption } from "@/components/store-picker";

// Lets an order be moved to another store when the wrong one was chosen.
export type StoreChange = {
  currentId: string;
  stores: StoreOption[];
  load: (clientId: string) => Promise<{ ok: true; store: StoreForOrder } | { ok: false; error: string }>;
  // The office also decides who the moved order counts for; a salesman's stays his.
  salesmen?: { id: string; full_name: string }[];
  orderSalesmanId?: string;
};

// An online order form: the office taking a new order, or anyone editing an
// existing one. (The salesman's own new-order screen is separate because it
// works offline from the device's copy of the catalog.) The page binds the
// client or order id into `action`, so this only sends the cart.
export function OrderForm({
  client: savedClient,
  products: savedProducts,
  action,
  redirectBase,
  salesmen: newOrderSalesmen,
  storeChange,
  initial,
  alreadyCharged = 0,
  submitLabel = "Place order",
  pendingLabel = "Placing order…",
  refreshDeviceCache = false,
}: {
  client: { name: string; balance: number; creditLimit: number; salesmanId?: string | null };
  products: OrderProduct[];
  action: (input: OrderFormInput) => Promise<OrderFormResult>;
  // Where to go afterwards: `${redirectBase}${orderId}`.
  redirectBase: string;
  // Shown as a "Counts for salesman" picker when given (the office's new order).
  salesmen?: { id: string; full_name: string }[];
  storeChange?: StoreChange;
  initial?: {
    lines: { productId: string; quantity: number; unitPrice: number }[];
    deliveryDate: string | null;
  };
  // What this order already adds to the client's balance (its live invoice),
  // so the credit warning doesn't count it twice when editing.
  alreadyCharged?: number;
  submitLabel?: string;
  pendingLabel?: string;
  // The salesman app keeps a copy of his orders on the phone; refresh it.
  refreshDeviceCache?: boolean;
}) {
  const router = useRouter();
  const { show } = useToast();
  // The store the order is being moved to, with its terms and prices.
  const [moved, setMoved] = useState<StoreForOrder | null>(null);
  const [picking, setPicking] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [storeError, setStoreError] = useState<string | null>(null);
  // The rates as they were for the order's own store, to work the new store's out from.
  const [ratesBefore, setRatesBefore] = useState<{
    prices: Record<string, number>;
    discounts: Record<string, number>;
  } | null>(null);
  const client = moved?.client ?? savedClient;
  const products = moved?.products ?? savedProducts;
  const salesmen = newOrderSalesmen ?? (moved ? storeChange?.salesmen : undefined);
  const [quantities, setQuantities] = useState<Record<string, number>>(() =>
    Object.fromEntries((initial?.lines ?? []).map((l) => [l.productId, l.quantity])),
  );
  // A saved order keeps only its final rate; read it back as a percentage off the list price
  // where it is one, so the form opens showing what was given.
  const split = (l: { productId: string; unitPrice: number }) =>
    splitRate(savedProducts.find((p) => p.id === l.productId)?.price ?? 0, l.unitPrice);
  const [prices, setPrices] = useState<Record<string, number>>(() =>
    Object.fromEntries((initial?.lines ?? []).map((l) => [l.productId, split(l).rate])),
  );
  const [discounts, setDiscounts] = useState<Record<string, number>>(() =>
    Object.fromEntries((initial?.lines ?? []).map((l) => [l.productId, split(l).pct])),
  );
  const initialDate = initial?.deliveryDate ?? "";
  const [deliveryDate, setDeliveryDate] = useState(initialDate);
  const [dateMissing, setDateMissing] = useState(false);
  const [salesmanId, setSalesmanId] = useState(
    savedClient.salesmanId && newOrderSalesmen?.some((s) => s.id === savedClient.salesmanId) ? savedClient.salesmanId : "",
  );
  const [error, setError] = useState<string | null>(null);
  // The server found the same products for this store within 7 days; placing again needs a yes.
  const [duplicate, setDuplicate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const dateFieldRef = useRef<HTMLDivElement>(null);

  // Never above the TP rate (it is locked; the database refuses more too).
  const rateFor = (p: OrderProduct) => Math.min(prices[p.id] ?? p.price, p.price);
  const priceFor = (p: OrderProduct) => netRate(rateFor(p), discounts[p.id] ?? 0);
  const totalQty = Object.values(quantities).reduce((s, q) => s + q, 0);
  const totalRs = products.reduce((sum, p) => sum + (quantities[p.id] ?? 0) * priceFor(p), 0);
  const overBy =
    client.creditLimit > 0 && totalQty > 0
      ? client.balance - (moved ? 0 : alreadyCharged) + totalRs - client.creditLimit
      : 0;

  // Many shops share a name, so a store is always shown with its area and address.
  const placeOf = (id?: string) => {
    const s = storeChange?.stores.find((x) => x.id === id);
    return s ? [s.areaName ?? "No area", s.address].filter(Boolean).join(" · ") : "";
  };
  const savedTp = (id: string) => savedProducts.find((p) => p.id === id)?.price ?? 0;
  const savedTotal = (initial?.lines ?? []).reduce((sum, l) => sum + l.quantity * l.unitPrice, 0);
  // Lines whose rate isn't what it was for the order's own store.
  const rateChanges =
    moved && ratesBefore
      ? products
          .filter((p) => (quantities[p.id] ?? 0) > 0)
          .map((p) => {
            const tp = savedTp(p.id);
            const before = ratesBefore;
            return {
              id: p.id,
              name: p.variant ? `${p.name} — ${p.variant}` : p.name,
              from: netRate(Math.min(before.prices[p.id] ?? tp, tp), before.discounts[p.id] ?? 0),
              to: priceFor(p),
            };
          })
          .filter((c) => c.from !== c.to)
      : [];

  function keepSavedStore() {
    if (ratesBefore) {
      setPrices(ratesBefore.prices);
      setDiscounts(ratesBefore.discounts);
      setRatesBefore(null);
    }
    setMoved(null);
    setPicking(false);
    setStoreError(null);
    setError(null);
    setDuplicate(false);
  }

  async function pickStore(id: string) {
    if (!storeChange || openingId) return;
    setStoreError(null);
    setOpeningId(id);
    try {
      const result = await storeChange.load(id);
      if (!result.ok) {
        setStoreError(result.error);
        return;
      }
      const before = ratesBefore ?? { prices, discounts };
      setRatesBefore(before);
      const nextPrices: Record<string, number> = {};
      const nextDiscounts: Record<string, number> = {};
      for (const p of result.store.products) {
        const tp = savedTp(p.id);
        const next = rateForNewStore(
          { rate: before.prices[p.id] ?? tp, pct: before.discounts[p.id] ?? 0 },
          tp,
          p.price,
        );
        nextPrices[p.id] = next.rate;
        nextDiscounts[p.id] = next.pct;
      }
      setPrices(nextPrices);
      setDiscounts(nextDiscounts);
      setMoved(result.store);
      const listed = (sid?: string | null) => !!sid && !!storeChange.salesmen?.some((s) => s.id === sid);
      setSalesmanId(
        listed(result.store.client.salesmanId)
          ? result.store.client.salesmanId!
          : listed(storeChange.orderSalesmanId)
            ? storeChange.orderSalesmanId!
            : "",
      );
      setPicking(false);
      setError(null);
      setDuplicate(false);
    } catch {
      setStoreError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setOpeningId(null);
    }
  }

  async function handleSubmit(allowDuplicate = false) {
    if (submittingRef.current) return;
    setError(null);
    setDuplicate(false);
    const items = products
      .map((p) => ({ product_id: p.id, quantity: quantities[p.id] ?? 0, unit_price: priceFor(p) }))
      .filter((i) => i.quantity > 0);
    if (items.length === 0) {
      setError("Add at least one product with a quantity.");
      return;
    }
    // A date already on the order may be kept even if it has passed; a newly
    // chosen one must be today or later.
    if (!deliveryDate || (deliveryDate !== initialDate && deliveryDate < todayPakistanISO())) {
      setDeliveryDate("");
      setDateMissing(true);
      dateFieldRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (salesmen && !salesmanId) {
      setError("Choose the salesman this order counts for.");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const result = await action({
        items,
        expectedDeliveryDate: deliveryDate,
        ...(salesmen ? { salesmanId } : {}),
        ...(moved ? { clientId: moved.client.id } : {}),
        ...(allowDuplicate ? { allowDuplicate } : {}),
      });
      if (!result.ok) {
        setError(result.error);
        setDuplicate(result.duplicate === true);
        submittingRef.current = false;
        setSubmitting(false);
        return;
      }
      if (refreshDeviceCache) {
        await import("@/lib/offline/sync").then((m) => m.pullLatestData()).catch(() => {});
      }
      if (result.warning) show(result.warning, "error");
      else show(result.message, "success");
      router.push(`${redirectBase}${result.orderId}`);
    } catch {
      submittingRef.current = false;
      setSubmitting(false);
      setError("Couldn't reach the server. Check your connection and try again.");
    }
  }

  return (
    <div className="space-y-3">
      {storeChange && (
        <div
          className={`rounded-2xl border bg-surface p-3.5 shadow-sm ${
            moved ? "border-accent/40 bg-accent/5" : "border-zinc-200/80 dark:border-zinc-800"
          }`}
        >
          <div className="flex items-center gap-3">
            <Store size={18} className="shrink-0 text-accent" />
            <div className="min-w-0 flex-1 text-sm">
              {moved && (
                <p className="mb-1 text-xs text-zinc-500 dark:text-zinc-400">
                  From <span className="line-through">{savedClient.name}</span> · {placeOf(storeChange.currentId)}
                </p>
              )}
              <p className="font-semibold text-zinc-900 dark:text-zinc-50">
                {moved && <ArrowRight size={14} className="mr-1.5 inline" aria-label="Moved to" />}
                {client.name}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{placeOf(moved?.client.id ?? storeChange.currentId)}</p>
            </div>
            <button
              type="button"
              onClick={() => (picking ? setPicking(false) : setPicking(true))}
              disabled={submitting}
              className="shrink-0 rounded-full border border-zinc-300 px-3.5 py-2 text-xs font-semibold text-zinc-700 active:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:active:bg-zinc-900"
            >
              {picking ? "Close" : "Change store"}
            </button>
          </div>
          {picking && (
            <div className="mt-3 border-t border-zinc-100 pt-3 dark:border-zinc-800">
              <StorePicker
                stores={storeChange.stores.filter((s) => s.id !== storeChange.currentId && s.id !== moved?.client.id)}
                busyId={openingId}
                onPick={pickStore}
              />
              {storeError && <p className="mt-2 text-sm font-medium text-zinc-900 dark:text-zinc-50">{storeError}</p>}
            </div>
          )}
          {moved && !picking && (
            <div className="mt-3 space-y-2 border-t border-zinc-100 pt-3 text-sm text-zinc-700 dark:border-zinc-800 dark:text-zinc-300">
              {rateChanges.length > 0 ? (
                <>
                  <p>Rates for this store are different:</p>
                  <ul className="space-y-1">
                    {rateChanges.map((c) => (
                      <li key={c.id} className="flex justify-between gap-3">
                        <span className="min-w-0">{c.name}</span>
                        <span className="shrink-0 font-semibold">
                          {formatRs(c.from)} → {formatRs(c.to)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p>The rates are the same for this store.</p>
              )}
              <p>
                Total {formatRs(savedTotal)} → <b>{formatRs(totalRs)}</b>
              </p>
              {storeChange.salesmen && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  If a delivery challan was already made, it is cancelled and a new one is made for this store. Print the
                  new one from the ERP.
                </p>
              )}
              <button type="button" onClick={keepSavedStore} disabled={submitting} className="text-xs font-semibold underline">
                Undo: keep the first store
              </button>
            </div>
          )}
        </div>
      )}

      {overBy > 0 && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-2xl bg-zinc-900 px-3.5 py-3 text-sm text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          <TriangleAlert size={17} className="mt-0.5 shrink-0" />
          <span>
            This order takes {client.name} <b>{formatRs(overBy)}</b> over their credit limit.{" "}
            {moved ? "If a challan was already made, it needs approval first." : "You can still save it."}
          </span>
        </div>
      )}

      {products.length === 0 ? (
        <p className="py-8 text-center text-sm text-zinc-500">No active products in the catalog.</p>
      ) : (
        <div className="grid items-start gap-2.5 lg:grid-cols-2">
          {products.map((p) => (
            <OrderProductLine
              key={p.id}
              product={p}
              listPrice={p.price}
              price={rateFor(p)}
              discountPct={discounts[p.id] ?? 0}
              onDiscountChange={(pct) => setDiscounts((d) => ({ ...d, [p.id]: clampDiscount(pct) }))}
              qty={quantities[p.id] ?? 0}
              onQtyChange={(qty) =>
                setQuantities((q) => ({ ...q, [p.id]: Math.max(0, Math.min(100000, Math.floor(qty))) }))
              }
              onPriceChange={(price) => setPrices((pr) => ({ ...pr, [p.id]: Math.max(0, price) }))}
            />
          ))}
        </div>
      )}

      <div className="grid items-start gap-3 lg:grid-cols-2">
        <div ref={dateFieldRef}>
          <DeliveryDateField
            value={deliveryDate}
            invalid={dateMissing && !deliveryDate}
            onChange={(date) => {
              setDeliveryDate(date);
              setDateMissing(false);
            }}
          />
        </div>
        {salesmen && (
          <label className="block rounded-2xl border border-zinc-200/80 bg-surface p-3.5 shadow-sm dark:border-zinc-800">
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">Counts for salesman</span>
            <span className="mb-2 block text-xs text-zinc-500 dark:text-zinc-400">
              Normally the client&apos;s own salesman, so their sales figures stay right.
            </span>
            <select
              value={salesmanId}
              onChange={(e) => setSalesmanId(e.target.value)}
              aria-label="Salesman this order counts for"
              className="w-full rounded-xl border border-zinc-300 bg-surface px-3 py-2.5 text-sm dark:border-zinc-700"
            >
              <option value="" disabled>
                Choose salesman…
              </option>
              {salesmen.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name}
                  {s.id === client.salesmanId ? (moved ? " (store's salesman)" : " (client's salesman)") : ""}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {error && (
        <div className="rounded-xl bg-zinc-900 px-3 py-2 text-sm text-white dark:bg-zinc-100 dark:text-zinc-900">
          {duplicate && <TriangleAlert size={16} className="mb-0.5 mr-1.5 inline" />}
          {error}
          {duplicate && (
            <button
              type="button"
              onClick={() => handleSubmit(true)}
              disabled={submitting}
              className="mt-2 block rounded-lg border border-white/40 px-3 py-1.5 text-xs font-semibold dark:border-zinc-900/40"
            >
              It&apos;s a different order: {storeChange ? "move it anyway" : "place it anyway"}
            </button>
          )}
        </div>
      )}

      <Button
        type="button"
        onClick={() => handleSubmit()}
        disabled={submitting || openingId !== null || totalQty === 0}
        className="w-full py-3.5"
      >
        {submitting
          ? pendingLabel
          : totalQty > 0
            ? `${submitLabel} · ${totalQty} item${totalQty === 1 ? "" : "s"} · ${formatRs(totalRs)}`
            : submitLabel}
      </Button>
    </div>
  );
}
