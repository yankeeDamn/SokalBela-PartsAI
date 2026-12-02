import { normalizePartNumber } from "./normalize";

export type Sample = {
  reference: string;
  name: string;
  family: string;
  aliases: string[];
  evidence: string;
};

export const samples: Sample[] = [
  {
    reference: "DEMO-001",
    name: "Tapered roller bearing",
    family: "Wheel end",
    aliases: ["wheel bearing", "হুইল বিয়ারিং", "व्हील बेयरिंग"],
    evidence:
      "Record the markings on both the cone and cup. Add the bore, outside diameter and width.",
  },
  {
    reference: "DEMO-002",
    name: "Trailer brake drum",
    family: "Braking",
    aliases: ["brake drum", "ব্রেক ড্রাম", "ब्रेक ड्रम"],
    evidence:
      "Record the casting reference and mounting dimensions. Include the axle identification plate if available.",
  },
  {
    reference: "DEMO-003",
    name: "Hub oil seal",
    family: "Wheel end",
    aliases: ["oil seal", "অয়েল সিল", "ऑयल सील"],
    evidence:
      "Record the seal markings, shaft diameter, housing bore and width.",
  },
  {
    reference: "DEMO-004",
    name: "Spring brake chamber",
    family: "Braking",
    aliases: ["air chamber", "ব্রেক চেম্বার", "ब्रेक चेंबर"],
    evidence:
      "Record the label and mounting reference from the existing assembly.",
  },
  {
    reference: "DEMO-005",
    name: "Suspension bush",
    family: "Suspension",
    aliases: ["bushing", "সাসপেনশন বুশ", "सस्पेंशन बुश"],
    evidence:
      "Record the suspension assembly reference and the bush dimensions.",
  },
  {
    reference: "DEMO-006",
    name: "Telescopic tipping cylinder",
    family: "Hydraulics",
    aliases: ["tipper ram", "টিপিং সিলিন্ডার", "टिपिंग सिलेंडर"],
    evidence:
      "Use the cylinder nameplate and mounting reference when requesting identification.",
  },
];

export const families = [...new Set(samples.map((part) => part.family))];

export function searchSamples(query: string, family = "") {
  const text = query.trim().normalize("NFKC").toLocaleLowerCase();
  const number = normalizePartNumber(query);
  return samples.filter(
    (part) =>
      (!family || part.family === family) &&
      (normalizePartNumber(part.reference) === number ||
        [part.name, part.family, ...part.aliases].some((value) =>
          value.toLocaleLowerCase().includes(text),
        )),
  );
}
