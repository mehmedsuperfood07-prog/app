import type { ClientCategory, ClientSubtype } from "@shared/constants";

// The shapes the order app's server sends (lib/offline/db.ts and lib/orders.ts there).
export type Client = {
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
  overdue: number;
  oldest_days_late: number | null;
};
export type CatalogProduct = { id: string; name: string; variant: string | null; unit: string; pack_size: string; default_price: number; active: boolean };
export type PriceOverride = { client_id: string; product_id: string; special_price: number };
export type OrderRow = {
  id: string;
  status: string;
  created_at: string;
  client_id: string;
  client_name: string;
  total: number;
  expected_delivery_date: string | null;
};
export type SalesCopy = { clients: Client[]; products: CatalogProduct[]; priceOverrides: PriceOverride[]; orders: OrderRow[]; fetched_at: string };

export type Place = { latitude: number; longitude: number; accuracy: number; mocked?: boolean };

// `price` is the TP rate for the store: its special price, else the product's.
export type OrderProduct = { id: string; name: string; variant: string | null; unit: string; pack_size: string; price: number };

export type PendingOrder = {
  id: string;
  user_id: string;
  client_id: string;
  client_name: string;
  items: { product_id: string; product_name: string; quantity: number; unit_price: number }[];
  expected_delivery_date: string;
  location: Place | null;
  created_offline_at: string;
  error?: string; // the server's refusal; it isn't sent again until asked
};

export type OrderDetail = {
  id: string;
  status: string;
  created_at: string;
  expected_delivery_date: string | null;
  client: { id: string; name: string; address: string | null; phone: string | null } | null;
  order_items: {
    id: string;
    quantity: number;
    unit_price_at_order_time: number;
    product: { id: string; name: string; variant: string | null; unit: string; pack_size: string } | null;
  }[];
};
export type StoreOption = { id: string; name: string; areaName: string | null; address: string | null; phone: string | null };
export type OrderForEditing = {
  id: string;
  status: string;
  expectedDeliveryDate: string | null;
  client: { id: string; name: string; balance: number; creditLimit: number };
  products: OrderProduct[];
  lines: { productId: string; quantity: number; unitPrice: number }[];
};
export type StoreForOrder = { client: { id: string; name: string; balance: number; creditLimit: number }; products: OrderProduct[] };

export type DeliveryStatus = "assigned" | "picked_up" | "on_the_way" | "delivered";
export type DeliveryRow = {
  id: string;
  expected_delivery_date: string | null;
  delivery_status: DeliveryStatus;
  client: { id: string; name: string; address: string | null } | null;
};
export type DeliveryList = { deliveries: DeliveryRow[]; completed: { id: string; deliveredAt: string; clientName: string; address: string | null }[] };
export type DeliveryDetail = {
  id: string;
  expected_delivery_date: string | null;
  delivery_status: DeliveryStatus;
  client: { id: string; name: string; address: string | null; phone: string | null } | null;
  items: { id: string; quantity: number; product: { id: string; name: string; variant: string | null; unit: string; pack_size: string } | null }[];
};
