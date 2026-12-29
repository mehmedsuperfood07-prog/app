import { listMyAreas } from "@/lib/areas";
import { getMyClient, updateMyClient, type MyClientEdit } from "@/lib/clients";
import { mobileRoute, readBody, text, textOrNull } from "@/lib/mobile-api";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const { id } = await params;
  return mobileRoute(request, "salesman", async () => {
    const [client, areas] = await Promise.all([getMyClient(id), listMyAreas()]);
    if (!client) throw new Error("This shop isn't on your list any more.");
    // The shop's own area stays in the list even if he no longer covers it.
    const keep = client.area && !areas.some((a) => a.id === client.area!.id) ? [client.area] : [];
    return { client, areas: [...areas, ...keep] };
  });
}

export async function PUT(request: Request, { params }: Params) {
  const { id } = await params;
  return mobileRoute(request, "salesman", async () => {
    const b = await readBody(request);
    await updateMyClient(id, {
      name: text(b.name),
      client_category: text(b.client_category) as MyClientEdit["client_category"],
      client_subtype: text(b.client_subtype) as MyClientEdit["client_subtype"],
      address: textOrNull(b.address),
      area_id: textOrNull(b.area_id),
      phone: textOrNull(b.phone),
      contact_person_name: textOrNull(b.contact_person_name),
      contact_person_designation: textOrNull(b.contact_person_designation),
      contact_person_phone: textOrNull(b.contact_person_phone),
    });
  });
}
