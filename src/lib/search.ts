import { Job, PaintSpec } from "./models";

/**
 * Normalizes text for forgiving search matching:
 * - Lowercases
 * - Treats hyphens, slashes, commas, brackets, etc. as word separators
 * - Collapses extra whitespace
 */
export function normalizeSearchText(text: string | undefined | null): string {
  if (!text) return "";
  return text
    .toLowerCase()
    .replace(/[-–—/\\,.;:()[\]{}|•]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenizeQuery(query: string): string[] {
  const normalized = normalizeSearchText(query);
  if (!normalized) return [];
  return normalized.split(" ").filter(Boolean);
}

export function matchesQuery(fields: (string | undefined | null)[], query: string): boolean {
  const tokens = tokenizeQuery(query);
  if (tokens.length === 0) return true;
  const haystack = normalizeSearchText(fields.filter(Boolean).join(" "));
  return tokens.every((token) => haystack.includes(token));
}

export interface JobSearchResult {
  job: Job;
  matchingSpecs: PaintSpec[];
}

function getSpecText(spec: PaintSpec): string {
  return normalizeSearchText(
    [
      spec.area,
      spec.what,
      spec.manufacturer,
      spec.range,
      spec.colourName,
      spec.colourCode,
      spec.finish,
      spec.notes,
    ]
      .filter(Boolean)
      .join(" ")
  );
}

function getJobBaseText(job: Job): string {
  return normalizeSearchText(
    [
      job.name,
      job.clientName,
      job.clientEmail,
      job.clientPhone,
      job.status,
      typeof job.dueDate === "string" ? job.dueDate : "",
    ]
      .filter(Boolean)
      .join(" ")
  );
}

/**
 * Searches jobs using tokenized multi-field matching.
 * A query like "Lauriston House - Outside" or "Plinth Thunder Cloud"
 * matches across job details AND each individual paint spec, returning
 * the specific matching specs so they can be highlighted right away.
 */
export function searchJobs(jobs: Job[], query: string): JobSearchResult[] {
  const tokens = tokenizeQuery(query);
  if (tokens.length === 0) {
    return jobs.map((job) => ({ job, matchingSpecs: job.paintSpecs }));
  }

  const results: JobSearchResult[] = [];

  for (const job of jobs) {
    const jobBase = getJobBaseText(job);
    const matchingSpecs: PaintSpec[] = [];
    const allSpecTexts: string[] = [];

    for (const spec of job.paintSpecs) {
      const specText = getSpecText(spec);
      allSpecTexts.push(specText);
      const combined = `${jobBase} ${specText}`;
      if (tokens.every((token) => combined.includes(token))) {
        matchingSpecs.push(spec);
      }
    }

    if (matchingSpecs.length > 0) {
      results.push({ job, matchingSpecs });
    } else {
      const fullJobText = `${jobBase} ${allSpecTexts.join(" ")}`;
      if (tokens.every((token) => fullJobText.includes(token))) {
        results.push({ job, matchingSpecs: job.paintSpecs });
      }
    }
  }

  return results;
}
