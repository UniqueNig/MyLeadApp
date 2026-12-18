// Links into the Samples section of the owner's portfolio Studio, prefilled with
// what Fieldnote knows about a lead. The Studio reads ?url= for a business with
// a website, or the business details for one without.

export const STUDIO_SAMPLES_URL = "https://emmanuelfaniyi.vercel.app/studio/samples";

type SampleLead = {
  companyName: string;
  website?: string;
  niche?: string;
  city?: string;
  country?: string;
  phone?: string;
  whatsappDigits?: string | null;
  email?: string;
  address?: string;
};

export function newSampleLink(lead: SampleLead) {
  const params = new URLSearchParams();
  if (lead.website) {
    params.set("url", lead.website);
  } else {
    params.set("name", lead.companyName);
    const extra: [string, string | null | undefined][] = [
      ["type", lead.niche],
      ["city", lead.city],
      ["country", lead.country],
      ["phone", lead.phone?.split(/[;,/]/)[0]?.trim()],
      ["whatsapp", lead.whatsappDigits],
      ["email", lead.email],
      ["address", lead.address],
    ];
    for (const [key, value] of extra) if (value) params.set(key, value);
  }
  return `${STUDIO_SAMPLES_URL}/new?${params.toString()}`;
}
