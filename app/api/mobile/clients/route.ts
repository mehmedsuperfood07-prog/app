import { createMyClient, type NewClientInput } from "@/lib/clients";
import { mobileRoute, readBody, text, textOrNull } from "@/lib/mobile-api";

export async function POST(request: Request) {
  return mobileRoute(request, "salesman", async () => {
    const b = await readBody(request);
    await createMyClient({
      name: text(b.name),
      client_category: text(b.client_category) as NewClientInput["client_category"],
      client_subtype: text(b.client_subtype) as NewClientInput["client_subtype"],
      address: textOrNull(b.address),
      area_id: textOrNull(b.area_id),
      phone: textOrNull(b.phone),
      contact_person_name: textOrNull(b.contact_person_name),
      contact_person_designation: textOrNull(b.contact_person_designation),
      contact_person_phone: textOrNull(b.contact_person_phone),
      payment_term: text(b.payment_term) as NewClientInput["payment_term"],
      credit_limit: Number(b.credit_limit ?? 0),
    });
  });
}
