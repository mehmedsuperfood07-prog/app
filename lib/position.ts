"use client";

// The phone's location for something being done right now: an order, a delivery, a visit. It is
// never required and never holds the person up: no answer in time means it is saved without one.

export type PhonePosition = { latitude: number; longitude: number; accuracy: number };

export function quickPosition(): Promise<PhonePosition | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 120_000 },
    );
  });
}

export function within<T>(work: Promise<T | null>, ms: number): Promise<T | null> {
  return Promise.race([work, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);
}
