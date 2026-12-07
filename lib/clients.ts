import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { dbErrorMessage } from "@/lib/errors";
import { isSubtypeInCategory } from "@/lib/constants";
import type { PaymentTerm } from "@/components/payment-term-fields";

export {
  CLIENT_CATEGORIES,
  CLIENT_CATEGORY_LABELS,
  CLIENT_SUBTYPES_BY_CATEGORY,
  CLIENT_SUBTYPE_LABELS,
  type ClientCategory,
  type ClientSubtype,
} from "@/lib/constants";
import type { ClientCategory, ClientSubtype } from "@/lib/constants";

export type ClientRecord = {
  id: string;
  name: string;
  client_category: ClientCategory;
  client_subtype: ClientSubtype;
  address: string | null;
  phone: string | null;
  contact_person_name: string | null;
  contact_person_designation: string | null;
  contact_person_phone: string | null;
  payment_term: PaymentTerm;
  credit_limit: number;
  current_balance: number;
  active: boolean;
  area: { id: string; name: string } | null;
  salesman: { id: string; full_name: string } | null;
};

export type ClientInput = {
  name: string;
  client_category: ClientCategory;
  client_subtype: ClientSubtype;
  address?: string | null;
  area_id?: string | null;
  phone?: string | null;
  contact_person_name?: string | null;
  contact_person_designation?: string | null;
  contact_person_phone?: string | null;
  payment_term: PaymentTerm;
  credit_limit: number;
  assigned_salesman_id?: string | null;
};

const CLIENT_COLUMNS =
  "id, name, client_category, client_subtype, address, phone, contact_person_name, contact_person_designation, contact_person_phone, payment_term, credit_limit, current_balance, active, area:areas(id, name), salesman:profiles(id, full_name)";

export async function listClients(): Promise<ClientRecord[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("clients").select(CLIENT_COLUMNS).order("name");
  return (data ?? []) as unknown as ClientRecord[];
}

// These three are the admin-only client-management operations (full edit
// access to any client, including credit_limit/active/reassignment) — as
// opposed to createMyClient below, which a salesman uses to add their own
// new client. Server Actions are independently addressable POST endpoints,
// not gated by which page links to them, so the role check has to happen
// here rather than relying on "only the admin page renders this form."
async function requireAdminCaller() {
  const caller = await getCurrentProfile();
  if (!caller || caller.role !== "admin") {
    throw new Error("Only an admin can manage client accounts.");
  }
}

function validateClient(input: {
  name: string;
  credit_limit: number;
  client_category: string;
  client_subtype: string;
  payment_term: string;
}) {
  if (!input.name) throw new Error("Client name is required.");
  if (!Number.isFinite(input.credit_limit) || input.credit_limit < 0) {
    throw new Error("Credit limit must be a number, 0 or more.");
  }
  if (!isSubtypeInCategory(input.client_category, input.client_subtype)) {
    throw new Error("Choose a valid client type.");
  }
  if (input.payment_term !== "cash" && input.payment_term !== "credit") {
    throw new Error("Choose a valid payment term.");
  }
}

// A cash client never carries a credit limit, no matter what a request
// says — the UI already hides the field for "cash", this just makes sure
// a direct/tampered request can't set one behind the scenes either.
function normalizePaymentTerm<T extends { payment_term: PaymentTerm; credit_limit: number }>(
  input: T,
): T {
  return input.payment_term === "cash" ? { ...input, credit_limit: 0 } : input;
}

// Many shops share a name (client, 2026-11-08), each its own customer. That is fine as long as
// the area and address tell them apart.
async function refuseIfSameShop(input: { name: string; area_id?: string | null; address?: string | null }, exceptId?: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("client_name_clash", {
    p_name: input.name,
    p_area: input.area_id ?? null,
    p_address: input.address ?? null,
    p_except: exceptId ?? null,
  });
  if (error) throw new Error(dbErrorMessage(error));
  if (data) {
    throw new Error(`There is already a ${input.name} in this area. If this is another shop, enter the full address of both so they can be told apart.`);
  }
}

export async function createClientRecord(input: ClientInput) {
  validateClient(input);
  await requireAdminCaller();
  await refuseIfSameShop(input);

  const supabase = await createClient();
  const { error } = await supabase.from("clients").insert(normalizePaymentTerm(input));
  if (error) throw new Error(dbErrorMessage(error));
}

export async function updateClientRecord(id: string, input: ClientInput) {
  validateClient(input);
  await requireAdminCaller();
  await refuseIfSameShop(input, id);

  const supabase = await createClient();
  const { error } = await supabase
    .from("clients")
    .update(normalizePaymentTerm(input))
    .eq("id", id);
  if (error) throw new Error(dbErrorMessage(error));
}

export async function setClientActive(id: string, active: boolean) {
  await requireAdminCaller();

  const supabase = await createClient();
  const { error } = await supabase
    .from("clients")
    .update({ active })
    .eq("id", id);
  if (error) throw new Error(dbErrorMessage(error));
}

// Salesman-facing: RLS already scopes "clients" select/insert to the
// caller's own assigned clients, so these just add search/area narrowing
// on top of that instead of re-implementing ownership checks.
export async function listMyClients(filters: {
  search?: string;
  areaId?: string;
}): Promise<ClientRecord[]> {
  const supabase = await createClient();
  let query = supabase
    .from("clients")
    .select(CLIENT_COLUMNS)
    .eq("active", true)
    .order("name");

  if (filters.search) query = query.ilike("name", `%${filters.search}%`);
  if (filters.areaId) query = query.eq("area_id", filters.areaId);

  const { data } = await query;
  return (data ?? []) as unknown as ClientRecord[];
}

export type NewClientInput = {
  name: string;
  client_category: ClientCategory;
  client_subtype: ClientSubtype;
  address?: string | null;
  area_id?: string | null;
  phone?: string | null;
  contact_person_name?: string | null;
  contact_person_designation?: string | null;
  contact_person_phone?: string | null;
  payment_term: PaymentTerm;
  credit_limit: number;
};

export async function createMyClient(input: NewClientInput) {
  validateClient(input);
  await refuseIfSameShop(input);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in.");

  const { error } = await supabase
    .from("clients")
    .insert({ ...normalizePaymentTerm(input), assigned_salesman_id: user.id });
  if (error) throw new Error(dbErrorMessage(error));
}

// A salesman corrects his own store's details (owner, 2026-12-07). Only these columns: the
// credit terms, balance, salesman and active stay with the office, and the database refuses
// them anyway (guard_client_update). RLS limits the update to his own stores.
export type MyClientEdit = {
  name: string;
  client_category: ClientCategory;
  client_subtype: ClientSubtype;
  address: string | null;
  area_id: string | null;
  phone: string | null;
  contact_person_name: string | null;
  contact_person_designation: string | null;
  contact_person_phone: string | null;
};

export async function getMyClient(id: string): Promise<ClientRecord | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("clients").select(CLIENT_COLUMNS).eq("id", id).maybeSingle();
  return (data ?? null) as unknown as ClientRecord | null;
}

export async function updateMyClient(id: string, input: MyClientEdit) {
  if (!input.name) throw new Error("The shop's name is required.");
  if (!isSubtypeInCategory(input.client_category, input.client_subtype)) {
    throw new Error("Choose a valid client type.");
  }
  await refuseIfSameShop(input, id);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clients")
    .update(input)
    .eq("id", id)
    .select("id");
  if (error) throw new Error(dbErrorMessage(error));
  if (!data || data.length === 0) {
    throw new Error("You can only change your own shops. Ask the office to change this one.");
  }
}

export type ClientChange = {
  id: number;
  client_id: string;
  changed_at: string;
  field: string;
  old_value: string | null;
  new_value: string | null;
  changer: { full_name: string; role: string } | null;
};

// The office's view of what changed on each shop, newest first (client_changes, admin only).
export async function listClientChanges(): Promise<{
  byClient: Map<string, ClientChange[]>;
  // Shops a salesman changed in the last 30 days, flagged so the office notices them.
  editedBySalesman: Set<string>;
}> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("client_changes")
    .select("id, client_id, changed_at, field, old_value, new_value, changer:profiles(full_name, role)")
    .order("changed_at", { ascending: false })
    .limit(1000);
  const byClient = new Map<string, ClientChange[]>();
  const editedBySalesman = new Set<string>();
  const since = Date.now() - 30 * 24 * 3600 * 1000;
  for (const row of (data ?? []) as unknown as ClientChange[]) {
    if (row.changer?.role === "salesman" && new Date(row.changed_at).getTime() >= since) {
      editedBySalesman.add(row.client_id);
    }
    const list = byClient.get(row.client_id) ?? [];
    list.push(row);
    byClient.set(row.client_id, list);
  }
  return { byClient, editedBySalesman };
}
