import { useMemo } from "react";
import { PENDING_VISIT, prospectsKey, withPending, type PendingVisit, type ProspectsCopy } from "@/lib/prospects";
import { useProfile } from "@/lib/session";
import { useStored, useStoredAll } from "@/lib/store";

export function useProspects(): ProspectsCopy {
  const id = useProfile()?.id ?? "";
  const copy = useStored<ProspectsCopy>(prospectsKey(id));
  const pending = useStoredAll<PendingVisit>(PENDING_VISIT);
  return useMemo(() => withPending(copy, pending, id), [copy, pending, id]);
}
