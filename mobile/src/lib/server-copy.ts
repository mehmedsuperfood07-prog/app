import { useCallback, useEffect, useState } from "react";
import { NoConnection } from "@/lib/net";
import { currentUser } from "@/lib/session";
import { useStored, write } from "@/lib/store";

export const PAGE_COPY = "page:";
export const pageKey = (name: string) => `${PAGE_COPY}${currentUser()?.id ?? ""}:${name}`;

// Something a screen asks the server for, with the phone's last copy of it shown meanwhile and
// when there is no internet. `offline` is true once the server couldn't be reached.
export function useServerCopy<T>(name: string, load: () => Promise<T>) {
  const key = pageKey(name);
  const data = useStored<T>(key);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // `load` belongs to `name`: the same name always loads the same thing.
  const reload = useCallback(async () => {
    try {
      write(key, await load());
      setError(null);
      setOffline(false);
    } catch (err) {
      setOffline(err instanceof NoConnection);
      setError(err instanceof Error ? err.message : "Couldn't load this. Try again.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void reload().finally(() => setRefreshing(false));
  }, [reload]);

  return { data, error, offline, reload, refreshing, onRefresh };
}
