import * as Network from "expo-network";
import { useSyncExternalStore } from "react";

// The server didn't answer (no internet, or it is down), as opposed to answering "no".
export class NoConnection extends Error {
  constructor(message = "No internet. Try again when you are connected.") {
    super(message);
  }
}

let online = true;
const listeners = new Set<() => void>();
const reconnected = new Set<() => void>();

function set(next: boolean) {
  if (next === online) return;
  online = next;
  listeners.forEach((l) => l());
  if (next) reconnected.forEach((l) => l());
}

// Only whether the phone is on a network. Android's own "internet reachable" asks Google, and our
// server may answer when Google is blocked: so with any network, try.
const connected = (s: Network.NetworkState) => s.isConnected !== false;

export async function checkConnection(): Promise<boolean> {
  try {
    set(connected(await Network.getNetworkStateAsync()));
  } catch {
    // Can't tell: leave it as it was.
  }
  return online;
}

Network.addNetworkStateListener((s) => set(connected(s)));
void checkConnection();

export const isOnline = () => online;
export function onReconnect(work: () => void): () => void {
  reconnected.add(work);
  return () => reconnected.delete(work);
}
export function useOnline(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    isOnline,
    () => true,
  );
}

// Nobody waits longer than this on a connection that has died without saying so.
export const TIMEOUT_MS = 20_000;

export async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
  try {
    return await fetch(input, { ...init, signal: stop.signal });
  } finally {
    clearTimeout(timer);
  }
}
