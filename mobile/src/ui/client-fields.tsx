import { CLIENT_CATEGORIES, CLIENT_CATEGORY_LABELS, CLIENT_SUBTYPE_LABELS, CLIENT_SUBTYPES_BY_CATEGORY, type ClientCategory, type ClientSubtype } from "@shared/constants";
import { Select } from "@/ui/inputs";
import { Field, Section } from "@/ui/kit";

export type ClientForm = {
  name: string;
  client_category: ClientCategory;
  client_subtype: ClientSubtype;
  address: string;
  phone: string;
  area_id: string;
  contact_person_name: string;
  contact_person_designation: string;
  contact_person_phone: string;
};
export const EMPTY_CLIENT: ClientForm = {
  name: "",
  client_category: "retailer",
  client_subtype: "imt",
  address: "",
  phone: "",
  area_id: "",
  contact_person_name: "",
  contact_person_designation: "",
  contact_person_phone: "",
};

// The shop's details, for a new shop and for correcting one.
export function ClientFields({ form, areas, onChange, children }: { form: ClientForm; areas: { id: string; name: string }[]; onChange: (next: Partial<ClientForm>) => void; children?: React.ReactNode }) {
  return (
    <>
      <Field label="Name" value={form.name} onChangeText={(name) => onChange({ name })} autoCapitalize="words" />
      <Select
        label="Category"
        value={form.client_category}
        options={CLIENT_CATEGORIES.map((k) => ({ key: k, label: CLIENT_CATEGORY_LABELS[k] }))}
        onChange={(k) => onChange({ client_category: k as ClientCategory, client_subtype: CLIENT_SUBTYPES_BY_CATEGORY[k as ClientCategory][0] })}
      />
      <Select
        label="Type"
        value={form.client_subtype}
        options={(CLIENT_SUBTYPES_BY_CATEGORY[form.client_category] ?? []).map((k) => ({ key: k, label: CLIENT_SUBTYPE_LABELS[k] }))}
        onChange={(k) => onChange({ client_subtype: k as ClientSubtype })}
      />
      <Field label="Address" value={form.address} onChangeText={(address) => onChange({ address })} />
      <Field label="Phone" value={form.phone} onChangeText={(phone) => onChange({ phone })} keyboardType="phone-pad" />
      <Select label="Area" value={form.area_id} options={[{ key: "", label: "No area" }, ...areas.map((a) => ({ key: a.id, label: a.name }))]} onChange={(area_id) => onChange({ area_id })} />
      {children}
      <Section title="Contact person" closed={!form.contact_person_name && !form.contact_person_designation && !form.contact_person_phone}>
        <Field label="Contact name" value={form.contact_person_name} onChangeText={(contact_person_name) => onChange({ contact_person_name })} autoCapitalize="words" />
        <Field label="Designation" value={form.contact_person_designation} onChangeText={(contact_person_designation) => onChange({ contact_person_designation })} autoCapitalize="words" />
        <Field label="Mobile number" value={form.contact_person_phone} onChangeText={(contact_person_phone) => onChange({ contact_person_phone })} keyboardType="phone-pad" />
      </Section>
    </>
  );
}
