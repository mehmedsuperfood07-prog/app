import { useCallback, useState } from "react";
import { toast } from "@/ui/dialogs";

// Pulling a list down fetches it again, and says so when it can't.
export function useRefresh(work: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    work()
      .catch((err: unknown) => toast(err instanceof Error ? err.message : "Couldn't refresh.", true))
      .finally(() => setRefreshing(false));
  }, [work]);
  return { refreshing, onRefresh };
}
