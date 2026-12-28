"use client";

import { useState } from "react";
import { MapPin, Search, UserRound } from "lucide-react";
import { matchesWords } from "@/lib/search";

export type StoreOption = {
  id: string;
  name: string;
  areaName: string | null;
  address: string | null;
  phone: string | null;
  // Shown to the office only; a salesman's stores are all his own.
  salesmanName: string | null;
};

const SHOWN = 30;

// Finds a store by any words of its name, area, address, phone or salesman. The address is
// always shown: many shops share a name, and the wrong one is why this is being used.
export function StorePicker({
  stores,
  busyId,
  onPick,
}: {
  stores: StoreOption[];
  busyId: string | null;
  onPick: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const found = stores.filter((s) =>
    matchesWords(
      query,
      [s.name, s.areaName, s.address, s.phone, s.phone?.replace(/\D/g, ""), s.salesmanName].filter(Boolean).join(" "),
    ),
  );

  return (
    <div>
      <div className="relative mb-2">
        <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, area, address or phone"
          aria-label="Search stores"
          className="w-full rounded-xl border border-zinc-200 bg-surface py-2.5 pl-10 pr-3 text-sm shadow-sm dark:border-zinc-800"
        />
      </div>
      {found.length === 0 ? (
        <p className="py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">No store matches your search.</p>
      ) : (
        <ul className="max-h-80 space-y-1.5 overflow-y-auto">
          {found.slice(0, SHOWN).map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => onPick(s.id)}
                disabled={busyId !== null}
                className="w-full rounded-xl border border-zinc-200 bg-surface px-3 py-2.5 text-left active:bg-zinc-50 disabled:opacity-60 dark:border-zinc-800 dark:active:bg-zinc-900"
              >
                <span className="block text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                  {s.name}
                  {busyId === s.id && <span className="ml-2 text-xs font-normal text-zinc-500">Opening…</span>}
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="flex items-center gap-1">
                    <MapPin size={11} className="shrink-0" />
                    {[s.areaName ?? "No area", s.address ?? "No address"].join(" · ")}
                  </span>
                  {s.phone && <span>{s.phone}</span>}
                  {s.salesmanName && (
                    <span className="flex items-center gap-1">
                      <UserRound size={11} className="shrink-0" /> {s.salesmanName}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {found.length > SHOWN && (
        <p className="mt-2 text-center text-xs text-zinc-500 dark:text-zinc-400">
          Showing {SHOWN} of {found.length}. Type more to narrow it down.
        </p>
      )}
    </div>
  );
}
