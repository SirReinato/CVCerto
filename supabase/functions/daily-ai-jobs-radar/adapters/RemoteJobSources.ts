import type { JobFetchOptions, JobSourceAdapter, NormalizedCandidateJob } from "./JobSourceAdapter.ts";
import { normalizeText, RADAR_REMOTE_SNIPPET_LENGTH } from "../filters/deterministicFilter.ts";

const HIMALAYAS = "https://himalayas.app";
const JOBICY = "https://jobicy.com";
const hour = 60 * 60 * 1000;
const searchCache = new Map<string, { until: number; data: Promise<Record<string, unknown>[]> }>();

function object(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function plainText(value: unknown) {
  return text(value)
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:nbsp|#160);/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ").trim();
}

function httpsUrl(value: unknown, origin?: string) {
  const input = text(value);
  try {
    const url = new URL(input);
    return url.protocol === "https:" && !url.username && !url.password && (!origin || url.origin === origin)
      ? input : "";
  } catch {
    return "";
  }
}

function date(value: unknown) {
  const millis = typeof value === "number" ? value * 1000 : Date.parse(text(value));
  return Number.isFinite(millis) && Math.abs(millis) < 8.64e15 ? new Date(millis) : null;
}

function seniority(values: unknown): NormalizedCandidateJob["seniority"] {
  if (!Array.isArray(values)) return undefined;
  const levels = values.map((value) => normalizeText(text(value)));
  if (levels.some((level) => ["entry level", "junior"].includes(level))) return "junior";
  if (levels.some((level) => ["mid level", "midweight"].includes(level))) return "mid";
  return undefined;
}

class SourceRateLimit extends Error {
  readonly retryAfterMs: number;

  constructor(retryAfter: string | null) {
    super("HTTP 429");
    const delay = retryAfter && /^\d+$/.test(retryAfter)
      ? Number(retryAfter) * 1000 : Date.parse(retryAfter ?? "") - Date.now();
    this.retryAfterMs = Number.isFinite(delay) ? Math.max(hour, delay) : hour;
  }
}

async function requestJobs(url: URL, request: typeof fetch, timeout = 6000) {
  const response = await request(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(timeout),
    redirect: "error",
  });
  if (response.status === 429) throw new SourceRateLimit(response.headers.get("Retry-After"));
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = object(await response.json());
  if (payload?.success === false || !Array.isArray(payload?.jobs)) throw new Error("Lista de vagas inválida.");
  return payload.jobs.map(object).filter((job): job is Record<string, unknown> => job !== null);
}

function cachedSearch(url: URL, request: typeof fetch, timeout?: number) {
  if (request !== fetch) return requestJobs(url, request, timeout);
  const key = url.href;
  const previous = searchCache.get(key);
  const now = Date.now();
  if (previous && previous.until > now) return previous.data;
  if (searchCache.size >= 48) {
    const oldest = searchCache.keys().next().value;
    if (oldest) searchCache.delete(oldest);
  }
  const data = requestJobs(url, request, timeout).catch((error) => {
    // Respeita o intervalo do provedor durante limitação e evita bursts de retentativas.
    const entry = searchCache.get(key);
    if (entry?.data === data && error instanceof SourceRateLimit) entry.until = Date.now() + error.retryAfterMs;
    else if (entry?.data === data) searchCache.delete(key);
    throw error;
  });
  searchCache.set(key, { until: now + hour, data });
  return data;
}

export class HimalayasAdapter implements JobSourceAdapter {
  readonly sourceName = "himalayas";
  constructor(private readonly request = fetch) {}

  async fetchJobs(options: JobFetchOptions): Promise<NormalizedCandidateJob[]> {
    const url = new URL("/jobs/api/search", HIMALAYAS);
    url.search = new URLSearchParams({
      q: options.keywords, country: "BR", timezone: "-3", ai_training: "hide",
      seniority: "Entry-level,Mid-level", sort: "relevant",
    }).toString();
    const jobs = await cachedSearch(url, this.request, options.timeoutMs);
    const now = Date.now();
    return jobs.flatMap((job) => {
      const guid = httpsUrl(job.guid, HIMALAYAS);
      const application = httpsUrl(job.applicationLink);
      const title = plainText(job.title);
      const ends = date(job.expiryDate);
      const countries = job.locationRestrictions;
      const timezones = job.timezoneRestrictions;
      if (!guid || !application || !title || !ends || ends.getTime() <= now) return [];
      if (Array.isArray(countries) && countries.length && !countries.some((entry) =>
        ["brazil", "brasil", "br"].includes(normalizeText(text(entry))))) return [];
      if (Array.isArray(timezones) && timezones.length && !timezones.includes(-3)) return [];
      const sourceDescription = plainText(job.description);
      return [{
        source: this.sourceName, externalId: guid, sourceUrl: application, title,
        companyName: plainText(job.companyName) || "Empresa Confidencial",
        locationRaw: "Remoto · Brasil",
        sourceDescription: sourceDescription || undefined,
        summarySnippet: (sourceDescription || plainText(job.excerpt)).slice(0, RADAR_REMOTE_SNIPPET_LENGTH),
        publishedAt: date(job.pubDate)?.toISOString() ?? null, expiresAt: ends.toISOString(),
        seniority: seniority(job.seniority),
      }];
    });
  }

  async isUnavailable(guid: string): Promise<boolean> {
    const valid = httpsUrl(guid, HIMALAYAS);
    if (!valid) return true;
    const path = new URL(valid).pathname;
    if (!/^\/companies\/[a-z0-9-]+\/jobs\/[a-z0-9-]+\/?$/i.test(path)) return true;
    const response = await this.request(new URL(`/jobs/api${path}`, HIMALAYAS), {
      signal: AbortSignal.timeout(4000), redirect: "error",
    });
    return response.status === 404 || response.status === 410;
  }
}

export class JobicyAdapter implements JobSourceAdapter {
  readonly sourceName = "jobicy";
  constructor(private readonly request = fetch) {}

  async fetchJobs(options: JobFetchOptions): Promise<NormalizedCandidateJob[]> {
    const url = new URL("/api/jobs", JOBICY);
    url.search = new URLSearchParams({
      geo: "latam,anywhere", level: "entry-level,junior,midweight", count: "30", tag: options.keywords,
    }).toString();
    const jobs = await cachedSearch(url, this.request, options.timeoutMs);
    const now = Date.now();
    return jobs.flatMap((job) => {
      const geography = text(job.jobGeo).split(/[,;/]/).map(normalizeText);
      const acceptsBrazil = geography.some((entry) => ["anywhere", "latam", "latin america", "south america", "brazil", "brasil", "worldwide"].includes(entry));
      const restrictsBrazil = /\b(?:except|excluding|exclude|exceto) (?:brazil|brasil)\b/.test(normalizeText(text(job.jobGeo)));
      const url = httpsUrl(job.url, JOBICY);
      const title = plainText(job.jobTitle);
      const published = date(job.pubDate);
      const ends = date(job.expiryDate);
      if (!acceptsBrazil || restrictsBrazil || !url || !title || !Number.isSafeInteger(job.id) ||
          Number(job.id) <= 0 || !published || (ends && ends.getTime() <= now)) return [];
      const sourceDescription = plainText(job.jobDescription);
      return [{
        source: this.sourceName, externalId: String(job.id), sourceUrl: url, title,
        companyName: plainText(job.companyName) || "Empresa Confidencial",
        locationRaw: "Remoto · Brasil",
        sourceDescription: sourceDescription || undefined,
        summarySnippet: (sourceDescription || plainText(job.jobExcerpt)).slice(0, RADAR_REMOTE_SNIPPET_LENGTH),
        publishedAt: published.toISOString(),
        expiresAt: ends?.toISOString() ?? new Date(published.getTime() + 30 * 24 * hour).toISOString(),
        seniority: seniority(job.jobLevelSlugs),
      }];
    });
  }

  async unavailableIds(ids: string[]): Promise<string[]> {
    const valid = [...new Set(ids)].filter((value) => /^[1-9]\d*$/.test(value)).slice(0, 100);
    if (!valid.length) return [];
    const url = new URL("/api/jobs/status", JOBICY);
    url.searchParams.set("ids", valid.join(","));
    const states = await requestJobs(url, this.request, 4000);
    return states.filter((row) => row.status === "closed" || row.status === "unknown")
      .map((row) => String(row.id)).filter((id) => valid.includes(id));
  }
}
