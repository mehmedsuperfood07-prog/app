"use client";

import Dexie, { type EntityTable } from "dexie";
import type { ClientCategory, ClientSubtype } from "@/lib/constants";

// Local-first cache for the salesman's client list, catalog, and order
// history, plus the outbox of orders taken while offline. Dataset sizes
// here are small (a handful of salesmen, tens of clients each, a short
// product catalog) so we deliberately skip fussing over IndexedDB
// secondary indexes — plain arrays filtered in JS are simpler and fast
// enough at this scale.

export type CachedClient = {
  id: string;
  name: string;
  client_category: ClientCategory;
  client_subtype: ClientSubtype;
  address: string | null;
  phone: string | null;
  credit_limit: number;
  current_balance: number;
  active: boolean;
  area_id: string | null;
  area_name: string | null;
  // From the ERP once linked (erp.order_app_credit): what is past its due date, and how
  // late the oldest is. 0 / null while unlinked.
  overdue?: number;
  oldest_days_late?: number | null;
};

export type CachedProduct = {
  id: string;
  name: string;
  variant: string | null;
  unit: string;
  pack_size: string;
  default_price: number;
  active: boolean;
};

export type CachedPriceOverride = {
  id: string; // `${client_id}:${product_id}`
  client_id: string;
  product_id: string;
  special_price: number;
};

// A synced order, cached for offline viewing of history. Denormalized
// (client name inlined) so rendering the list never needs a second query.
export type CachedOrder = {
  id: string;
  status: string;
  created_at: string;
  client_id: string;
  client_name: string;
  total: number;
  // "YYYY-MM-DD"; null for orders placed before the field existed.
  expected_delivery_date: string | null;
};

export type PendingOrderItem = {
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
};

// An order taken offline (or while online — the flow is identical),
// queued locally until it can be pushed to the server. unit_price is
// whatever the salesman actually entered for that line (the default is
// the catalog/override price, but it's editable for on-the-spot
// discounts) — it's sent to the server as-is, not recomputed there.
export type PendingOrder = {
  id: string;
  client_id: string;
  client_name: string;
  items: PendingOrderItem[];
  // "YYYY-MM-DD", the day the salesman promised delivery. Missing on orders
  // that were already queued on a phone before the field existed.
  expected_delivery_date?: string | null;
  // Where the phone was when it was taken, if it could tell.
  location?: { latitude: number; longitude: number; accuracy: number } | null;
  created_offline_at: string;
  status: "queued" | "syncing" | "failed";
  error?: string;
  // When the current sync attempt began — lets a later run tell an order
  // that's genuinely mid-flight from one orphaned by a closed tab.
  syncing_since?: number;
};

// Attendance marked with no internet, with its photo, until it can be sent (lib/attendance.ts).
export type PendingCheckIn = {
  id: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  photo: Blob;
  created_at: string;
  status: "queued" | "failed";
  error?: string;
};

// A prospect visit saved on the phone, waiting to be sent (erp.save_prospect_visit). Both ids
// are made here, so sending it twice stores it once.
export type PendingProspectVisit = {
  id: string;
  user_id: string; // sent only while this login is signed in
  prospect_id: string;
  store: { name?: string; area_id?: string | null; address?: string; store_type?: string };
  visit: {
    person_name: string;
    person_role: string | null;
    phone: string;
    result: string;
    next_visit: string | null;
    remarks: string;
    latitude?: number;
    longitude?: number;
    accuracy?: number;
  };
  created_at: string;
  status: "queued" | "failed";
  error?: string;
};

type SalesmanDb = Dexie & {
  clients: EntityTable<CachedClient, "id">;
  products: EntityTable<CachedProduct, "id">;
  priceOverrides: EntityTable<CachedPriceOverride, "id">;
  orders: EntityTable<CachedOrder, "id">;
  pendingOrders: EntityTable<PendingOrder, "id">;
  pendingCheckIns: EntityTable<PendingCheckIn, "id">;
  pendingProspectVisits: EntityTable<PendingProspectVisit, "id">;
  meta: EntityTable<{ key: string; value: unknown }, "key">;
};

export const db = new Dexie("mehmed-salesman") as SalesmanDb;

db.version(1).stores({
  clients: "id",
  products: "id",
  priceOverrides: "id",
  orders: "id",
  pendingOrders: "id",
});

db.version(2).stores({
  clients: "id",
  products: "id",
  priceOverrides: "id",
  orders: "id",
  pendingOrders: "id",
  pendingCheckIns: "id",
  meta: "key",
});

db.version(3).stores({
  clients: "id",
  products: "id",
  priceOverrides: "id",
  orders: "id",
  pendingOrders: "id",
  pendingCheckIns: "id",
  pendingProspectVisits: "id",
  meta: "key",
});
