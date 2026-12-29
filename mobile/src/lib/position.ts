import * as Location from "expo-location";
import type { Place } from "@/lib/types";

// The phone's location, read only when the person does something: marks attendance, takes an
// order, hands goods over, records a visit. Never in between. Android says when a place comes
// from a fake-location app (`mocked`), which a website can't know.

export const FAKE_LOCATION = "This phone is sending a false location. Turn off the fake location app, then try again.";

const toPlace = (l: Location.LocationObject): Place => ({
  latitude: l.coords.latitude,
  longitude: l.coords.longitude,
  accuracy: l.coords.accuracy ?? 9999,
  mocked: l.mocked === true,
});

async function allowed(ask: boolean): Promise<boolean> {
  const now = await Location.getForegroundPermissionsAsync();
  if (now.granted) return true;
  return ask && now.canAskAgain ? (await Location.requestForegroundPermissionsAsync()).granted : false;
}

// The exact place, for attendance: watches the signal settle and stops as soon as it is good
// (25 m), or takes the best it saw in 20 seconds.
export async function exactPosition(): Promise<Place> {
  if (!(await allowed(true))) {
    throw new Error("Location is turned off for this app. Turn it on in your phone's settings, then try again.");
  }
  const permission = await Location.getForegroundPermissionsAsync();
  if (permission.android?.accuracy === "coarse") {
    throw new Error("Allow this app your precise location in the phone's settings, then try again.");
  }
  if (!(await Location.hasServicesEnabledAsync())) {
    // Android offers to turn it on without leaving the app.
    await Location.enableNetworkProviderAsync().catch(() => {});
    if (!(await Location.hasServicesEnabledAsync())) throw new Error("Turn on your phone's location, then try again.");
  }

  const best = await new Promise<Place | null>((resolve) => {
    let found: Place | null = null;
    let watcher: Location.LocationSubscription | null = null;
    let over = false;
    const finish = () => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      watcher?.remove();
      resolve(found);
    };
    const timer = setTimeout(finish, 20_000);
    Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 }, (l) => {
      // A place remembered from earlier isn't where the person is now.
      if (Date.now() - l.timestamp > 60_000) return;
      const place = toPlace(l);
      if (!found || place.accuracy < found.accuracy || place.mocked) found = place;
      if (place.mocked || place.accuracy <= 25) finish();
    }).then(
      (w) => {
        watcher = w;
        if (over) w.remove();
      },
      finish,
    );
  });
  if (!best) throw new Error("Couldn't find your location. Step outside and try again.");
  return best;
}

// For an order, a delivery or a visit: never required, and never holds the person up.
export async function quickPosition(waitMs = 10_000): Promise<Place | null> {
  const find = async () => {
    if (!(await allowed(true))) return null;
    const recent = await Location.getLastKnownPositionAsync({ maxAge: 60_000, requiredAccuracy: 50 });
    return toPlace(recent ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })));
  };
  return Promise.race([find().catch(() => null), new Promise<null>((resolve) => setTimeout(() => resolve(null), waitMs))]);
}

export function metersBetween(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return Math.round(2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(a))));
}
