import { notFound } from "next/navigation";
import { getMyClient } from "@/lib/clients";
import { listMyAreas } from "@/lib/areas";
import { updateMyClientAction } from "@/lib/actions/clients";
import { ActionForm } from "@/components/action-form";
import { ClientTypeFields } from "@/components/client-type-fields";
import { Field, SelectField } from "@/components/form-field";
import { PageHeader } from "@/components/mobile/page-header";
import { SubmitButton } from "@/components/mobile/submit-button";
import { BottomActionBar } from "@/components/mobile/bottom-action-bar";

// A salesman corrects his own shop's details (owner, 2026-12-07). Credit terms, balance and
// salesman stay with the office; the database refuses them from here anyway.
export default async function EditClientPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [client, myAreas] = await Promise.all([getMyClient(id), listMyAreas()]);
  if (!client) notFound();

  // Keep the shop's current area in the list even if he no longer covers it, so saving
  // another correction doesn't move the shop.
  const areas =
    client.area && !myAreas.some((a) => a.id === client.area!.id)
      ? [...myAreas, client.area]
      : myAreas;

  return (
    <div>
      <PageHeader
        title="Edit shop"
        subtitle={client.name}
        backHref="/salesman"
        backLabel="My Clients"
      />

      <ActionForm action={updateMyClientAction} className="space-y-3.5 pb-24">
        <input type="hidden" name="id" value={client.id} />
        <Field label="Name" name="name" defaultValue={client.name} required />
        <ClientTypeFields
          defaultCategory={client.client_category}
          defaultSubtype={client.client_subtype}
        />
        <Field label="Address" name="address" defaultValue={client.address ?? ""} />
        <Field label="Phone" name="phone" type="tel" defaultValue={client.phone ?? ""} />
        <SelectField label="Area" name="area_id" defaultValue={client.area?.id ?? ""}>
          <option value="">No area</option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </SelectField>

        <div className="border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Concerned person
          </p>
          <div className="space-y-3.5">
            <Field
              label="Contact name"
              name="contact_person_name"
              defaultValue={client.contact_person_name ?? ""}
            />
            <div className="grid grid-cols-2 gap-3">
              <Field
                label="Designation"
                name="contact_person_designation"
                defaultValue={client.contact_person_designation ?? ""}
              />
              <Field
                label="Mobile number"
                name="contact_person_phone"
                type="tel"
                defaultValue={client.contact_person_phone ?? ""}
              />
            </div>
          </div>
        </div>

        <p className="rounded-xl bg-zinc-100 px-3.5 py-3 text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
          The credit limit, payment term and balance are set by the office. Every change you
          save here is shown to the office with your name.
        </p>

        <BottomActionBar>
          <SubmitButton variant="bar" pendingLabel="Saving…">
            Save changes
          </SubmitButton>
        </BottomActionBar>
      </ActionForm>
    </div>
  );
}
