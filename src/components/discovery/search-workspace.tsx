"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { useConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { DEFAULT_SCORE_WEIGHTS } from "@/lib/discovery/constants";
import type { NicheDTO, ScoreWeights, SearchProfileDTO } from "@/lib/discovery/types";
import type { LeadDTO } from "@/lib/leads/serialize";

type NicheFormState = {
  name: string;
  placesSearchTerms: string;
  osmTagFilters: string;
  needSignalRules: string;
  knownToolsToDetect: string;
  pitchAngles: string;
  scoreWeights: ScoreWeights;
};

type ProfileFormState = {
  id?: string;
  name: string;
  cities: string;
  country: string;
  nicheIds: string[];
};

type DiscoverySummary = {
  searched: number;
  imported: number;
  updated: number;
  duplicates: number;
  excluded: number;
  maxResults: number;
  searchedLocation: string;
  leads: LeadDTO[];
};

type BusinessExclusionDTO = { _id: string; type: "name" | "domain"; value: string };

const emptyNicheForm = (): NicheFormState => ({
  name: "",
  placesSearchTerms: "",
  osmTagFilters: "",
  needSignalRules: "",
  knownToolsToDetect: "",
  pitchAngles: "",
  scoreWeights: { ...DEFAULT_SCORE_WEIGHTS },
});

function nicheToForm(niche: NicheDTO): NicheFormState {
  return {
    name: niche.name,
    placesSearchTerms: niche.placesSearchTerms.join("\n"),
    osmTagFilters: niche.osmTagFilters.join("\n"),
    needSignalRules: niche.needSignalRules
      .map((rule) => `${rule.label} | ${rule.terms.join(", ")}`)
      .join("\n"),
    knownToolsToDetect: niche.knownToolsToDetect.join("\n"),
    pitchAngles: niche.pitchAngles.join("\n"),
    scoreWeights: { ...niche.scoreWeights },
  };
}

function splitList(value: string, max = 30) {
  return [
    ...new Set(
      value
        .split(/[\n,;]/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ].slice(0, max);
}

function splitCities(value: string, max = 30) {
  return [
    ...new Set(
      value
        .split(/[\r\n;]/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ].slice(0, max);
}

function buildSignalRules(value: string) {
  const usedKeys = new Set<string>();
  return value
    .split("\n")
    .map((line, index) => {
      const [rawLabel = "", ...rest] = line.split("|");
      const label = rawLabel.trim();
      const terms = splitList(rest.join("|"), 12);
      if (!label || !terms.length) return null;
      const baseKey = label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "")
        .slice(0, 48);
      let key = baseKey || `signal_${index + 1}`;
      let suffix = 2;
      while (usedKeys.has(key)) key = `${baseKey || "signal"}_${suffix++}`;
      usedKeys.add(key);
      return { key, label, terms };
    })
    .filter((rule): rule is NonNullable<typeof rule> => rule !== null)
    .slice(0, 12);
}

function formatDate(value?: string) {
  if (!value) return "Not run yet";
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(
    new Date(value),
  );
}

export function SearchWorkspace({
  initialNiches,
  initialProfiles,
  initialExclusions,
}: {
  initialNiches: NicheDTO[];
  initialProfiles: SearchProfileDTO[];
  initialExclusions: BusinessExclusionDTO[];
}) {
  const router = useRouter();
  const { confirm, dialog: confirmationDialog } = useConfirmationDialog();
  const [niches, setNiches] = useState(initialNiches);
  const [profiles, setProfiles] = useState(initialProfiles);
  const [exclusions, setExclusions] = useState(initialExclusions);
  const activeNiches = useMemo(() => niches.filter((niche) => niche.active), [niches]);
  const [nicheId, setNicheId] = useState(activeNiches[0]?._id ?? "");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");
  const [maxResults, setMaxResults] = useState(20);
  const [profileId, setProfileId] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [summary, setSummary] = useState<DiscoverySummary | null>(null);

  const [editingNicheId, setEditingNicheId] = useState<string | null>(null);
  const [nicheForm, setNicheForm] = useState<NicheFormState>(() => emptyNicheForm());
  const [nicheError, setNicheError] = useState("");
  const [nicheNotice, setNicheNotice] = useState("");
  const [isSavingNiche, setIsSavingNiche] = useState(false);
  const nicheEditorRef = useRef<HTMLFormElement>(null);
  const profileEditorRef = useRef<HTMLFormElement>(null);

  const [profileForm, setProfileForm] = useState<ProfileFormState>({
    name: "",
    cities: "",
    country: "",
    nicheIds: [],
  });
  const [profileError, setProfileError] = useState("");
  const [profileNotice, setProfileNotice] = useState("");
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [exclusionType, setExclusionType] = useState<"name" | "domain">("name");
  const [exclusionValue, setExclusionValue] = useState("");
  const [exclusionError, setExclusionError] = useState("");
  const [exclusionNotice, setExclusionNotice] = useState("");
  const [isSavingExclusion, setIsSavingExclusion] = useState(false);

  useEffect(() => {
    if (!editingNicheId) return;
    const frame = window.requestAnimationFrame(() => {
      const editor = nicheEditorRef.current;
      editor?.scrollIntoView({ behavior: "smooth", block: "center" });
      editor?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [editingNicheId]);

  useEffect(() => {
    if (!profileForm.id) return;
    const frame = window.requestAnimationFrame(() => {
      const editor = profileEditorRef.current;
      editor?.scrollIntoView({ behavior: "smooth", block: "center" });
      editor?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [profileForm.id]);

  function updateNicheForm<K extends keyof NicheFormState>(
    key: K,
    value: NicheFormState[K],
  ) {
    setNicheForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSearching(true);
    setSearchError("");
    setSummary(null);
    try {
      const response = await fetch("/api/discovery/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nicheId,
          city,
          country,
          maxResults,
          profileId: profileId || undefined,
        }),
      });
      const result = (await response.json()) as DiscoverySummary & { error?: string };
      if (!response.ok) {
        setSearchError(result.error ?? "The business search could not be completed.");
        return;
      }
      setSummary(result);
      if (profileId) {
        setProfiles((current) =>
          current.map((profile) =>
            profile._id === profileId
              ? {
                  ...profile,
                  lastRunAt: new Date().toISOString(),
                  nextNicheIndex:
                    (profile.nicheIds.indexOf(nicheId) + 1) % profile.nicheIds.length,
                  nextCityIndex:
                    (profile.cities.findIndex(
                      (item) => item.toLowerCase() === city.trim().toLowerCase(),
                    ) +
                      1) %
                    profile.cities.length,
                }
              : profile,
          ),
        );
      }
      router.refresh();
    } catch {
      setSearchError("Could not reach the app. Check your connection and try again.");
    } finally {
      setIsSearching(false);
    }
  }

  function startNewNiche() {
    setEditingNicheId(null);
    setNicheForm(emptyNicheForm());
    setNicheError("");
    setNicheNotice("");
  }

  function editNiche(niche: NicheDTO) {
    setEditingNicheId(niche._id);
    setNicheForm(nicheToForm(niche));
    setNicheError("");
    setNicheNotice("");
  }

  async function saveNiche(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNicheError("");
    setNicheNotice("");
    setIsSavingNiche(true);
    const payload = {
      name: nicheForm.name.trim(),
      placesSearchTerms: splitList(nicheForm.placesSearchTerms, 12),
      osmTagFilters: splitList(nicheForm.osmTagFilters, 20),
      needSignalRules: buildSignalRules(nicheForm.needSignalRules),
      knownToolsToDetect: splitList(nicheForm.knownToolsToDetect, 30),
      pitchAngles: splitList(nicheForm.pitchAngles, 12),
      scoreWeights: nicheForm.scoreWeights,
      active: true,
    };

    try {
      const response = await fetch(
        editingNicheId ? `/api/niches/${editingNicheId}` : "/api/niches",
        {
          method: editingNicheId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const result = (await response.json()) as { niche?: NicheDTO; error?: string };
      if (!response.ok || !result.niche) {
        setNicheError(result.error ?? "The niche could not be saved.");
        return;
      }

      setNiches((current) => {
        const exists = current.some((item) => item._id === result.niche?._id);
        return exists
          ? current.map((item) => (item._id === result.niche?._id ? result.niche! : item))
          : [...current, result.niche!].sort((left, right) =>
              left.name.localeCompare(right.name),
            );
      });
      setNicheId((current) => current || result.niche!._id);
      setEditingNicheId(result.niche._id);
      setNicheForm(nicheToForm(result.niche));
      setNicheNotice("Niche saved. Its tag filters are ready for local map search.");
      router.refresh();
    } catch {
      setNicheError("Could not reach the app. Check your connection and try again.");
    } finally {
      setIsSavingNiche(false);
    }
  }

  async function archiveNiche(niche: NicheDTO) {
    const confirmed = await confirm({
      eyebrow: niche.isPreset ? "NICHE LIBRARY" : "REMOVE NICHE",
      title: niche.isPreset ? `Hide ${niche.name}?` : `Delete ${niche.name}?`,
      description: niche.isPreset
        ? "This starter preset will be removed from active searches. You can restore it later."
        : "This custom niche will be removed from your library. The app will stop deletion if a saved search profile still uses it.",
      confirmLabel: niche.isPreset ? "Hide preset" : "Delete niche",
      tone: niche.isPreset ? "accent" : "danger",
    });
    if (!confirmed) return;
    setNicheError("");
    setNicheNotice("");
    try {
      const response = await fetch(`/api/niches/${niche._id}`, { method: "DELETE" });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setNicheError(result.error ?? "The niche could not be removed.");
        return;
      }
      if (niche.isPreset) {
        setNiches((current) =>
          current.map((item) =>
            item._id === niche._id ? { ...item, active: false } : item,
          ),
        );
      } else {
        setNiches((current) => current.filter((item) => item._id !== niche._id));
      }
      if (nicheId === niche._id) {
        const next = activeNiches.find((item) => item._id !== niche._id);
        setNicheId(next?._id ?? "");
      }
      if (editingNicheId === niche._id) startNewNiche();
      setNicheNotice(
        niche.isPreset ? "Preset hidden from active searches." : "Niche deleted.",
      );
      router.refresh();
    } catch {
      setNicheError("Could not reach the app. Check your connection and try again.");
    }
  }

  async function restoreNiche(niche: NicheDTO) {
    try {
      const response = await fetch(`/api/niches/${niche._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: niche.name,
          placesSearchTerms: niche.placesSearchTerms,
          osmTagFilters: niche.osmTagFilters,
          needSignalRules: niche.needSignalRules,
          knownToolsToDetect: niche.knownToolsToDetect,
          pitchAngles: niche.pitchAngles,
          scoreWeights: niche.scoreWeights,
          active: true,
        }),
      });
      const result = (await response.json()) as { niche?: NicheDTO; error?: string };
      if (!response.ok || !result.niche) {
        setNicheError(result.error ?? "The niche could not be restored.");
        return;
      }
      setNiches((current) =>
        current.map((item) => (item._id === niche._id ? result.niche! : item)),
      );
      setNicheNotice("Niche restored.");
      router.refresh();
    } catch {
      setNicheError("Could not reach the app. Check your connection and try again.");
    }
  }

  function applyProfile(profile: SearchProfileDTO) {
    const nextNiche = profile.nicheIds[profile.nextNicheIndex % profile.nicheIds.length];
    const selectedNiche = activeNiches.some((niche) => niche._id === nextNiche)
      ? nextNiche
      : profile.nicheIds.find((id) => activeNiches.some((niche) => niche._id === id));
    setProfileId(profile._id);
    setNicheId(selectedNiche ?? "");
    setCity(
      profile.cities[profile.nextCityIndex % profile.cities.length] ??
        profile.cities[0] ??
        "",
    );
    setCountry(profile.country);
  }

  function editProfile(profile: SearchProfileDTO) {
    setProfileForm({
      id: profile._id,
      name: profile.name,
      cities: profile.cities.join("\n"),
      country: profile.country,
      nicheIds: [...profile.nicheIds],
    });
    setProfileError("");
    setProfileNotice("");
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileError("");
    setProfileNotice("");
    setIsSavingProfile(true);
    const payload = {
      name: profileForm.name.trim(),
      cities: splitCities(profileForm.cities, 30),
      country: profileForm.country.trim(),
      nicheIds: profileForm.nicheIds,
      active: true,
    };

    try {
      const response = await fetch(
        profileForm.id
          ? `/api/search-profiles/${profileForm.id}`
          : "/api/search-profiles",
        {
          method: profileForm.id ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const result = (await response.json()) as {
        profile?: SearchProfileDTO;
        error?: string;
      };
      if (!response.ok || !result.profile) {
        setProfileError(result.error ?? "The search profile could not be saved.");
        return;
      }
      setProfiles((current) => {
        const exists = current.some((item) => item._id === result.profile?._id);
        return exists
          ? current.map((item) =>
              item._id === result.profile?._id ? result.profile! : item,
            )
          : [...current, result.profile!].sort((left, right) =>
              left.name.localeCompare(right.name),
            );
      });
      setProfileForm({
        id: result.profile._id,
        name: result.profile.name,
        cities: result.profile.cities.join("\n"),
        country: result.profile.country,
        nicheIds: result.profile.nicheIds,
      });
      setProfileNotice("Search profile saved.");
      router.refresh();
    } catch {
      setProfileError("Could not reach the app. Check your connection and try again.");
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function deleteProfile(profile: SearchProfileDTO) {
    const confirmed = await confirm({
      eyebrow: "SAVED SEARCHES",
      title: `Delete ${profile.name}?`,
      description:
        "This saved search profile will be removed. Its niches and leads will remain in your workspace.",
      confirmLabel: "Delete profile",
      tone: "danger",
    });
    if (!confirmed) return;
    setProfileError("");
    try {
      const response = await fetch(`/api/search-profiles/${profile._id}`, {
        method: "DELETE",
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setProfileError(result.error ?? "The profile could not be deleted.");
        return;
      }
      setProfiles((current) => current.filter((item) => item._id !== profile._id));
      if (profileId === profile._id) setProfileId("");
      if (profileForm.id === profile._id) {
        setProfileForm({ name: "", cities: "", country: "", nicheIds: [] });
      }
      setProfileNotice("Search profile deleted.");
      router.refresh();
    } catch {
      setProfileError("Could not reach the app. Check your connection and try again.");
    }
  }

  async function addExclusion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setExclusionError("");
    setExclusionNotice("");
    setIsSavingExclusion(true);
    try {
      const response = await fetch("/api/discovery/exclusions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: exclusionType, value: exclusionValue }),
      });
      const result = (await response.json()) as {
        exclusion?: BusinessExclusionDTO;
        error?: string;
      };
      if (!response.ok || !result.exclusion) {
        setExclusionError(result.error ?? "The exclusion could not be saved.");
        return;
      }
      setExclusions((current) =>
        [...current, result.exclusion!].sort((left, right) =>
          left.value.localeCompare(right.value),
        ),
      );
      setExclusionValue("");
      setExclusionNotice("Exclusion saved. Future searches will skip matching listings.");
      router.refresh();
    } catch {
      setExclusionError("Could not reach the app. Check your connection and try again.");
    } finally {
      setIsSavingExclusion(false);
    }
  }

  async function removeExclusion(exclusion: BusinessExclusionDTO) {
    const confirmed = await confirm({
      eyebrow: "EXCLUSION LIST",
      title: "Remove this exclusion?",
      description: `“${exclusion.value}” may appear in future searches after it is removed.`,
      confirmLabel: "Remove exclusion",
      tone: "danger",
    });
    if (!confirmed) return;
    setExclusionError("");
    setExclusionNotice("");
    try {
      const response = await fetch(`/api/discovery/exclusions/${exclusion._id}`, {
        method: "DELETE",
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setExclusionError(result.error ?? "The exclusion could not be removed.");
        return;
      }
      setExclusions((current) => current.filter((item) => item._id !== exclusion._id));
      setExclusionNotice("Exclusion removed.");
      router.refresh();
    } catch {
      setExclusionError("Could not reach the app. Check your connection and try again.");
    }
  }

  return (
    <div className="discovery-page">
      <div className="page-heading-row">
        <div>
          <p className="eyebrow">DISCOVERY AND RESEARCH</p>
          <h1>
            Find leads<span className="heading-period">.</span>
          </h1>
          <p className="page-subtitle">
            Search public business listings by niche and location, then enrich each record
            from its own website.
          </p>
        </div>
        <div className="discovery-heading-icon" aria-hidden="true">
          ⌕
        </div>
      </div>

      <div className="discovery-layout">
        <section className="discovery-main-column">
          <form className="discovery-card discovery-search-card" onSubmit={handleSearch}>
            <div className="discovery-card-heading">
              <div>
                <p className="eyebrow">ONE SEARCH AT A TIME</p>
                <h2>Choose who to look for</h2>
              </div>
              <span className="discovery-step-mark">01</span>
            </div>

            <div className="discovery-form-grid">
              <label className="form-field field-wide">
                <span>Niche</span>
                <select
                  required
                  value={nicheId}
                  onChange={(event) => {
                    setNicheId(event.target.value);
                    setProfileId("");
                  }}
                >
                  <option value="">Choose a niche</option>
                  {activeNiches.map((niche) => (
                    <option value={niche._id} key={niche._id}>
                      {niche.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>City or region</span>
                <input
                  value={city}
                  onChange={(event) => {
                    setCity(event.target.value);
                    setProfileId("");
                  }}
                  maxLength={120}
                  required
                  placeholder="e.g. Lagos"
                />
              </label>
              <label className="form-field">
                <span>Country</span>
                <input
                  value={country}
                  onChange={(event) => {
                    setCountry(event.target.value);
                    setProfileId("");
                  }}
                  maxLength={120}
                  required
                  placeholder="e.g. Nigeria"
                />
              </label>
              <label className="form-field">
                <span>Maximum results</span>
                <select
                  value={maxResults}
                  onChange={(event) => setMaxResults(Number(event.target.value))}
                >
                  {[10, 20, 30, 50].map((count) => (
                    <option value={count} key={count}>
                      {count} businesses
                    </option>
                  ))}
                </select>
              </label>
              {profiles.length ? (
                <label className="form-field">
                  <span>Saved search profile</span>
                  <select
                    value={profileId}
                    onChange={(event) => {
                      const profile = profiles.find(
                        (item) => item._id === event.target.value,
                      );
                      if (profile) applyProfile(profile);
                      else setProfileId("");
                    }}
                  >
                    <option value="">Manual search</option>
                    {profiles
                      .filter((profile) => profile.active)
                      .map((profile) => (
                        <option value={profile._id} key={profile._id}>
                          {profile.name}
                        </option>
                      ))}
                  </select>
                </label>
              ) : null}
            </div>

            {searchError ? (
              <p className="form-error" role="alert">
                {searchError}
              </p>
            ) : null}
            {summary ? (
              <div className="discovery-result-summary" role="status" aria-live="polite">
                <strong>
                  {summary.imported} new lead{summary.imported === 1 ? "" : "s"} saved
                </strong>
                <span>
                  {summary.searched} public listings checked around{" "}
                  {summary.searchedLocation}.
                </span>
                {summary.updated ? (
                  <span>
                    {summary.updated} existing lead{summary.updated === 1 ? "" : "s"}{" "}
                    updated with newly found public details.
                  </span>
                ) : null}
                {summary.duplicates ? (
                  <span>
                    {summary.duplicates} duplicate listing
                    {summary.duplicates === 1 ? "" : "s"} skipped.
                  </span>
                ) : null}
                {summary.excluded ? (
                  <span>
                    {summary.excluded} listing{summary.excluded === 1 ? "" : "s"} skipped
                    by your exclusion list.
                  </span>
                ) : null}
              </div>
            ) : null}

            <button
              className="button-primary discovery-submit"
              type="submit"
              disabled={isSearching || !activeNiches.length}
            >
              {isSearching ? "Searching public listings…" : "Find businesses"}
              {!isSearching ? <span aria-hidden="true">→</span> : null}
            </button>
            <p className="discovery-service-note">
              Search runs only when you click. Map data:{" "}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noreferrer"
              >
                © OpenStreetMap contributors
              </a>
              . City lookups are cached; the public geocoder is limited to one request per
              second.
            </p>
          </form>

          {summary?.leads.length ? (
            <section className="discovery-card discovery-results-card">
              <div className="discovery-card-heading">
                <div>
                  <p className="eyebrow">YOUR NEW RECORDS</p>
                  <h2>Review the businesses found</h2>
                </div>
                <Link className="quiet-link" href="/leads">
                  All leads →
                </Link>
              </div>
              <div className="discovery-result-list">
                {summary.leads.map((lead) => (
                  <article className="discovery-result-row" key={lead._id}>
                    <div>
                      <strong>{lead.companyName}</strong>
                      <span>
                        {[lead.city, lead.country].filter(Boolean).join(", ") ||
                          "Location not listed"}
                      </span>
                    </div>
                    <div className="discovery-result-actions">
                      <span>{lead.website ? "Website listed" : "No website listed"}</span>
                      <Link href={`/leads/${lead._id}`}>Open lead →</Link>
                    </div>
                  </article>
                ))}
              </div>
              <p className="discovery-review-note">
                Listings are starting points. Confirm business details and public contact
                information on each company’s own website.
              </p>
            </section>
          ) : null}

          <section className="discovery-card profile-card">
            <div className="discovery-card-heading">
              <div>
                <p className="eyebrow">REUSABLE SEARCHES</p>
                <h2>Search profiles</h2>
              </div>
              <span className="discovery-step-mark">02</span>
            </div>
            <div className="saved-profile-list">
              {profiles.length ? (
                profiles.map((profile) => (
                  <article className="saved-profile-row" key={profile._id}>
                    <div>
                      <strong>{profile.name}</strong>
                      <span>
                        {profile.cities.join(", ")} · {profile.country}
                      </span>
                      <small>
                        {profile.nicheIds.length} niche
                        {profile.nicheIds.length === 1 ? "" : "s"} · Last used{" "}
                        {formatDate(profile.lastRunAt)}
                      </small>
                    </div>
                    <div className="saved-profile-actions">
                      <button
                        className="button-quiet"
                        type="button"
                        onClick={() => applyProfile(profile)}
                      >
                        Use
                      </button>
                      <button
                        className="button-quiet"
                        type="button"
                        onClick={() => editProfile(profile)}
                      >
                        Edit
                      </button>
                      <button
                        className="button-delete"
                        type="button"
                        onClick={() => void deleteProfile(profile)}
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                ))
              ) : (
                <p className="discovery-empty-note">
                  Save a niche and a list of cities to make your next search quicker.
                </p>
              )}
            </div>

            <form
              className={`profile-editor${profileForm.id ? " is-editing" : ""}`}
              onSubmit={saveProfile}
              ref={profileEditorRef}
            >
              <h3>{profileForm.id ? "Edit search profile" : "Save a search profile"}</h3>
              <div className="discovery-form-grid">
                <label className="form-field">
                  <span>Profile name</span>
                  <input
                    value={profileForm.name}
                    onChange={(event) =>
                      setProfileForm((current) => ({
                        ...current,
                        name: event.target.value,
                      }))
                    }
                    maxLength={80}
                    required
                    placeholder="e.g. Lagos health practices"
                  />
                </label>
                <label className="form-field">
                  <span>Country</span>
                  <input
                    value={profileForm.country}
                    onChange={(event) =>
                      setProfileForm((current) => ({
                        ...current,
                        country: event.target.value,
                      }))
                    }
                    maxLength={120}
                    required
                    placeholder="Nigeria"
                  />
                </label>
                <label className="form-field field-wide">
                  <span>Cities or regions, one per line</span>
                  <textarea
                    value={profileForm.cities}
                    onChange={(event) =>
                      setProfileForm((current) => ({
                        ...current,
                        cities: event.target.value,
                      }))
                    }
                    rows={3}
                    required
                    placeholder={"Lagos\nAbuja"}
                  />
                </label>
                <fieldset className="profile-niche-picker field-wide">
                  <legend>Niches</legend>
                  <div>
                    {activeNiches.map((niche) => (
                      <label key={niche._id}>
                        <input
                          type="checkbox"
                          checked={profileForm.nicheIds.includes(niche._id)}
                          onChange={(event) =>
                            setProfileForm((current) => ({
                              ...current,
                              nicheIds: event.target.checked
                                ? [...current.nicheIds, niche._id]
                                : current.nicheIds.filter((id) => id !== niche._id),
                            }))
                          }
                        />
                        <span>{niche.name}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
              {profileError ? (
                <p className="form-error" role="alert">
                  {profileError}
                </p>
              ) : null}
              {profileNotice ? (
                <p className="discovery-inline-notice" role="status">
                  {profileNotice}
                </p>
              ) : null}
              <div className="editor-actions">
                <button
                  className="button-primary"
                  type="submit"
                  disabled={isSavingProfile}
                >
                  {isSavingProfile
                    ? "Saving…"
                    : profileForm.id
                      ? "Save changes"
                      : "Save profile"}
                </button>
                {profileForm.id ? (
                  <button
                    className="button-quiet"
                    type="button"
                    onClick={() =>
                      setProfileForm({ name: "", cities: "", country: "", nicheIds: [] })
                    }
                  >
                    New profile
                  </button>
                ) : null}
              </div>
            </form>
          </section>
        </section>

        <aside className="discovery-side-column">
          <section className="discovery-card niche-library-card">
            <div className="discovery-card-heading">
              <div>
                <p className="eyebrow">NICHE LIBRARY</p>
                <h2>Shape your search</h2>
              </div>
              <span className="discovery-step-mark">03</span>
            </div>
            <p className="discovery-side-intro">
              Start with a preset, then tune the map tags, signals, tools, and ideas to
              fit your market.
            </p>
            <div className="niche-list">
              {niches.map((niche) => (
                <article
                  className={`niche-list-row${niche.active ? "" : " niche-list-row-inactive"}`}
                  key={niche._id}
                >
                  <div>
                    <strong>{niche.name}</strong>
                    <span>
                      {niche.isPreset ? "Starter preset" : "Custom niche"}
                      {!niche.active ? " · Hidden" : ""}
                    </span>
                  </div>
                  <div className="niche-list-actions">
                    {niche.active ? (
                      <button
                        type="button"
                        className="button-quiet"
                        onClick={() => editNiche(niche)}
                      >
                        Edit
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="button-quiet"
                        onClick={() => void restoreNiche(niche)}
                      >
                        Restore
                      </button>
                    )}
                    <button
                      type="button"
                      className="button-delete"
                      onClick={() => niche.active && void archiveNiche(niche)}
                      disabled={!niche.active}
                    >
                      {niche.isPreset ? "Hide" : "Delete"}
                    </button>
                  </div>
                </article>
              ))}
            </div>

            <form
              className={`niche-editor${editingNicheId ? " is-editing" : ""}`}
              onSubmit={saveNiche}
              ref={nicheEditorRef}
            >
              <div className="niche-editor-heading">
                <h3>{editingNicheId ? "Edit niche" : "Add a niche"}</h3>
                {editingNicheId ? (
                  <button type="button" className="button-quiet" onClick={startNewNiche}>
                    New
                  </button>
                ) : null}
              </div>
              <label className="form-field">
                <span>Niche name</span>
                <input
                  value={nicheForm.name}
                  onChange={(event) => updateNicheForm("name", event.target.value)}
                  maxLength={80}
                  required
                  placeholder="e.g. Bookshops"
                />
              </label>
              <label className="form-field">
                <span>OSM tag filters, one key=value per line</span>
                <textarea
                  value={nicheForm.osmTagFilters}
                  onChange={(event) =>
                    updateNicheForm("osmTagFilters", event.target.value)
                  }
                  rows={3}
                  placeholder={"shop=books\namenity=library"}
                />
                <small>These narrow which public map listings are searched.</small>
              </label>
              <details className="niche-advanced-fields">
                <summary>Search terms, need signals, tools, and pitch ideas</summary>
                <label className="form-field">
                  <span>Provider search phrases, one per line</span>
                  <textarea
                    value={nicheForm.placesSearchTerms}
                    onChange={(event) =>
                      updateNicheForm("placesSearchTerms", event.target.value)
                    }
                    rows={2}
                  />
                  <small>
                    The current free map adapter uses OSM tag filters above; these phrases
                    are saved for compatible provider adapters.
                  </small>
                </label>
                <label className="form-field">
                  <span>Need signal rules: label | phrases to find</span>
                  <textarea
                    value={nicheForm.needSignalRules}
                    onChange={(event) =>
                      updateNicheForm("needSignalRules", event.target.value)
                    }
                    rows={4}
                    placeholder={
                      "Online booking | book online, make an appointment\nCustomer portal | customer portal, sign in"
                    }
                  />
                </label>
                <label className="form-field">
                  <span>Known tools, one per line</span>
                  <textarea
                    value={nicheForm.knownToolsToDetect}
                    onChange={(event) =>
                      updateNicheForm("knownToolsToDetect", event.target.value)
                    }
                    rows={2}
                  />
                </label>
                <label className="form-field">
                  <span>Pitch angles, one per line</span>
                  <textarea
                    value={nicheForm.pitchAngles}
                    onChange={(event) =>
                      updateNicheForm("pitchAngles", event.target.value)
                    }
                    rows={2}
                  />
                </label>
              </details>
              <details className="niche-advanced-fields">
                <summary>Scoring weights</summary>
                <div className="score-weight-grid">
                  {(Object.keys(DEFAULT_SCORE_WEIGHTS) as (keyof ScoreWeights)[]).map(
                    (key) => (
                      <label className="form-field" key={key}>
                        <span>
                          {key
                            .replace(/([A-Z])/g, " $1")
                            .replace(/^./, (letter) => letter.toUpperCase())}
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={nicheForm.scoreWeights[key]}
                          onChange={(event) =>
                            updateNicheForm("scoreWeights", {
                              ...nicheForm.scoreWeights,
                              [key]: Number(event.target.value),
                            })
                          }
                        />
                      </label>
                    ),
                  )}
                </div>
              </details>
              {nicheError ? (
                <p className="form-error" role="alert">
                  {nicheError}
                </p>
              ) : null}
              {nicheNotice ? (
                <p className="discovery-inline-notice" role="status">
                  {nicheNotice}
                </p>
              ) : null}
              <div className="editor-actions">
                <button className="button-primary" type="submit" disabled={isSavingNiche}>
                  {isSavingNiche
                    ? "Saving…"
                    : editingNicheId
                      ? "Save niche"
                      : "Add niche"}
                </button>
                {editingNicheId ? (
                  <button
                    type="button"
                    className="button-quiet"
                    onClick={() => {
                      const niche = niches.find((item) => item._id === editingNicheId);
                      if (niche) {
                        setNicheForm({
                          ...nicheToForm(niche),
                          name: `${niche.name} copy`,
                        });
                        setEditingNicheId(null);
                      }
                    }}
                  >
                    Clone
                  </button>
                ) : null}
              </div>
            </form>
          </section>
          <section className="discovery-card exclusion-card">
            <div className="discovery-card-heading">
              <div>
                <p className="eyebrow">SKIP THESE BUSINESSES</p>
                <h2>Exclusion list</h2>
              </div>
            </div>
            <p className="discovery-side-intro">
              Domains always deduplicate. Add a business name or domain to skip a chain,
              franchise, or organization in future searches.
            </p>
            <form className="exclusion-form" onSubmit={addExclusion}>
              <label className="form-field">
                <span>Match by</span>
                <select
                  value={exclusionType}
                  onChange={(event) =>
                    setExclusionType(event.target.value as "name" | "domain")
                  }
                >
                  <option value="name">Business name</option>
                  <option value="domain">Website domain</option>
                </select>
              </label>
              <label className="form-field">
                <span>{exclusionType === "domain" ? "Domain" : "Name contains"}</span>
                <input
                  value={exclusionValue}
                  onChange={(event) => setExclusionValue(event.target.value)}
                  maxLength={180}
                  required
                  placeholder={
                    exclusionType === "domain" ? "example.com" : "Example Group"
                  }
                />
              </label>
              {exclusionError ? (
                <p className="form-error" role="alert">
                  {exclusionError}
                </p>
              ) : null}
              {exclusionNotice ? (
                <p className="discovery-inline-notice" role="status">
                  {exclusionNotice}
                </p>
              ) : null}
              <button
                className="button-secondary"
                type="submit"
                disabled={isSavingExclusion}
              >
                {isSavingExclusion ? "Saving…" : "Add exclusion"}
              </button>
            </form>
            <ul className="exclusion-list">
              {exclusions.map((exclusion) => (
                <li key={exclusion._id}>
                  <span>
                    <small>{exclusion.type}</small>
                    {exclusion.value}
                  </span>
                  <button
                    type="button"
                    className="button-delete"
                    onClick={() => void removeExclusion(exclusion)}
                  >
                    Remove
                  </button>
                </li>
              ))}
              {!exclusions.length ? (
                <li className="exclusion-empty">No exclusions saved yet.</li>
              ) : null}
            </ul>
          </section>
        </aside>
      </div>
      {confirmationDialog}
    </div>
  );
}
