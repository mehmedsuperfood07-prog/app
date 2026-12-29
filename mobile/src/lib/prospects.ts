import { newId } from "@/lib/device";
import { isOnline, NoConnection } from "@/lib/net";
import { currentUser } from "@/lib/session";
import { read, readAll, remove, write } from "@/lib/store";
import { erp } from "@/lib/supabase";

// Stores a salesman visits that aren't customers yet (the website's lib/prospects.ts).
export const RESULTS = [
  { key: "interested", label: "Interested" },
  { key: "call_back", label: "Call back later" },
  { key: "not_interested", label: "Not interested" },
  { key: "other_supplier", label: "Buys from someone else" },
];
export const PERSON_ROLES = [
  { key: "owner", label: "Owner" },
  { key: "manager", label: "Manager" },
  { key: "purchaser", label: "Purchaser" },
  { key: "other", label: "Other" },
];
export const labelOf = (list: { key: string; label: string }[], key: string) => list.find((x) => x.key === key)?.label ?? key;

export type Visit = {
  id: string;
  visited_at: string;
  person_name: string | null;
  person_role: string | null;
  phone: string | null;
  result: string;
  next_visit: string | null;
  remarks: string | null;
  waiting?: boolean; // still on this phone
  failed?: string; // the server refused it
};
export type Prospect = {
  id: string;
  name: string;
  area_id: string | null;
  area: string | null;
  address: string | null;
  store_type: string | null;
  client_name: string | null;
  created_at: string;
  visits: Visit[];
};
export type ProspectsCopy = { today: string; prospects: Prospect[]; areas: { id: string; name: string; mine: boolean }[]; fetched_at?: string };

export type PendingVisit = {
  id: string;
  user_id: string;
  prospect_id: string;
  store: { name: string; area_id: string | null; address: string; store_type: string };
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
  error?: string;
};

export const PENDING_VISIT = "visit:";
export const prospectsKey = (userId: string) => `prospects:${userId}`;

export async function pullProspects(): Promise<void> {
  const user = currentUser();
  if (user?.role !== "salesman") return;
  write(prospectsKey(user.id), { ...(await erp<ProspectsCopy>("my_prospects")), fetched_at: new Date().toISOString() });
}

// The server's copy with the visits still on this phone put in, so the salesman sees what he
// just saved.
export function withPending(copy: ProspectsCopy | undefined, pending: PendingVisit[], userId: string): ProspectsCopy {
  const areas = copy?.areas ?? [];
  const prospects = (copy?.prospects ?? []).map((p) => ({ ...p, visits: [...p.visits] }));
  for (const doc of pending.filter((d) => d.user_id === userId).sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    let p = prospects.find((x) => x.id === doc.prospect_id);
    if (!p) {
      p = {
        id: doc.prospect_id,
        name: doc.store.name,
        area_id: doc.store.area_id,
        area: areas.find((a) => a.id === doc.store.area_id)?.name ?? null,
        address: doc.store.address || null,
        store_type: doc.store.store_type || null,
        client_name: null,
        created_at: doc.created_at,
        visits: [],
      };
      prospects.unshift(p);
    }
    if (p.visits.some((v) => v.id === doc.id)) continue;
    p.visits.unshift({
      id: doc.id,
      visited_at: doc.created_at,
      person_name: doc.visit.person_name || null,
      person_role: doc.visit.person_role,
      phone: doc.visit.phone || null,
      result: doc.visit.result,
      next_visit: doc.visit.next_visit,
      remarks: doc.visit.remarks || null,
      waiting: !doc.error,
      failed: doc.error,
    });
  }
  return { today: copy?.today ?? "", prospects, areas, fetched_at: copy?.fetched_at };
}

// The latest visit's next visit date, once it has come.
export function dueDate(p: Prospect, today: string): string | null {
  const next = p.visits[0]?.next_visit ?? null;
  return next && next <= today && !p.client_name ? next : null;
}

const send = (doc: PendingVisit, offlineAt: string | null) =>
  erp("save_prospect_visit", { p_visit_id: doc.id, p_prospect_id: doc.prospect_id, p_store: doc.store, p_visit: doc.visit, p_offline_at: offlineAt });

export async function saveVisit(input: Pick<PendingVisit, "prospect_id" | "store" | "visit">): Promise<"sent" | "saved"> {
  const user = currentUser();
  if (!user) throw new Error("You are signed out. Sign in again.");
  const doc: PendingVisit = { ...input, id: newId(), user_id: user.id, created_at: new Date().toISOString() };
  if (isOnline()) {
    try {
      await send(doc, null);
      // Shown from the phone until the fresh copy arrives.
      await pullProspects().catch(() => write(PENDING_VISIT + doc.id, doc));
      return "sent";
    } catch (err) {
      if (!(err instanceof NoConnection)) throw err;
    }
  }
  write(PENDING_VISIT + doc.id, doc);
  return "saved";
}

let sending: Promise<void> | null = null;
export function sendVisits(): Promise<void> {
  sending ??= sendAll().finally(() => {
    sending = null;
  });
  return sending;
}

async function sendAll(): Promise<void> {
  const user = currentUser();
  if (!user || !isOnline()) return;
  const waiting = readAll<PendingVisit>(PENDING_VISIT)
    .filter((d) => d.user_id === user.id && !d.error)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const done: string[] = [];
  for (const doc of waiting) {
    try {
      await send(doc, doc.created_at);
      done.push(doc.id);
    } catch (err) {
      if (err instanceof NoConnection) break;
      write(PENDING_VISIT + doc.id, { ...doc, error: err instanceof Error ? err.message : "The server refused it." });
    }
  }
  if (done.length === 0) return;
  await pullProspects().catch(() => {});
  done.forEach((id) => remove(PENDING_VISIT + id));
}

export const dismissVisit = (id: string) => remove(PENDING_VISIT + id);
export const savedProspects = (userId: string) => read<ProspectsCopy>(prospectsKey(userId));
