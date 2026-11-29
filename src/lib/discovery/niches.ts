import { Niche } from "@/models/Niche";

import { NICHE_PRESETS } from "@/lib/discovery/presets";

export async function ensureNichePresets() {
  await Niche.bulkWrite(
    NICHE_PRESETS.map((preset) => ({
      updateOne: {
        filter: { slug: preset.slug },
        update: {
          $setOnInsert: {
            ...preset,
            isPreset: true,
            active: true,
          },
        },
        upsert: true,
      },
    })),
    { ordered: false },
  );
}

export function slugFromName(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}
