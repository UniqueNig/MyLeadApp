// The owner's own past work, shown as proof in first messages. Only names,
// descriptions, and links saved in Settings are used. Client-safe.

export type ProofProject = { name: string; description?: string; url?: string };

// Words too common to say anything about which project fits a business.
const COMMON = new Set([
  "and",
  "the",
  "for",
  "with",
  "from",
  "website",
  "site",
  "app",
  "web",
  "online",
  "business",
  "businesses",
  "company",
  "services",
  "platform",
]);

function keywords(text: string) {
  return new Set(
    text
      .toLocaleLowerCase("en")
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word.length > 2 && !COMMON.has(word))
      // "clinics" and "clinic" should match.
      .map((word) => word.replace(/(?:ies|es|s)$/, "")),
  );
}

/** The saved project closest to this business; the first one when none is close. */
export function pickProject(
  projects: ProofProject[] | undefined,
  lead: { companyName?: string; niche?: string },
): ProofProject | undefined {
  const usable = (projects ?? []).filter((project) => project.name?.trim());
  const wanted = keywords(`${lead.niche ?? ""} ${lead.companyName ?? ""}`);
  const score = (project: ProofProject) =>
    [...keywords(`${project.name} ${project.description ?? ""}`)].filter((word) =>
      wanted.has(word),
    ).length;
  return usable.reduce<ProofProject | undefined>(
    (best, project) => (!best || score(project) > score(best) ? project : best),
    undefined,
  );
}

/** "I built Xclusive Glow, an online beauty store." */
export function builtSentence(project: ProofProject) {
  const what = project.description?.trim().replace(/[.!?]+$/, "");
  return `I built ${project.name.trim()}${what ? `, ${what}` : ""}.`;
}

/** Settings keep one project per line: name | what it is | link. */
export function parseProjects(text: string): ProofProject[] {
  return text
    .split("\n")
    .map((line) => {
      const url = line.match(/https?:\/\/\S+/i)?.[0];
      const [name = "", ...rest] = line
        .replace(url ?? "", "")
        .split("|")
        .map((part) => part.trim().replace(/[\s,:–-]+$/, ""))
        .filter(Boolean);
      return { name, description: rest.join(", ") || undefined, url };
    })
    .filter((project) => project.name);
}

export function formatProjects(projects: ProofProject[]) {
  return projects
    .map((project) =>
      [project.name, project.description, project.url].filter(Boolean).join(" | "),
    )
    .join("\n");
}
