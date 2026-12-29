"use client";

import { ActionForm } from "@/components/action-form";
import { advanceDeliveryAction } from "@/lib/actions/deliveries";
import { quickPosition, within } from "@/lib/position";

// The rider's next step. Handing the goods over also keeps where that was, if the phone says so
// in time.
export function DeliveryStepForm({ handingOver, children }: { handingOver: boolean; children: React.ReactNode }) {
  async function advance(formData: FormData) {
    if (handingOver) {
      const at = await within(quickPosition(), 4000);
      if (at) {
        formData.set("latitude", String(at.latitude));
        formData.set("longitude", String(at.longitude));
        formData.set("accuracy", String(at.accuracy));
      }
    }
    return advanceDeliveryAction(formData);
  }
  return <ActionForm action={advance}>{children}</ActionForm>;
}
