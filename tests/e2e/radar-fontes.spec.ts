import { expect, test } from "@playwright/test";
import { HimalayasAdapter, JobicyAdapter } from "../../supabase/functions/daily-ai-jobs-radar/adapters/RemoteJobSources";
import { filterAndDeduplicateCandidates } from "../../supabase/functions/daily-ai-jobs-radar/filters/deterministicFilter";

test("Himalayas mantém o link original e aceita vagas abertas no Brasil", async () => {
  const expiryDate = Math.floor(Date.now() / 1000) + 3600;
  const listing = {
    title: "Azure Support Engineer",
    companyName: "Cloud Example",
    guid: "https://himalayas.app/companies/cloud-example/jobs/azure-support",
    applicationLink: "https://careers.example.com/apply?id=4&utm_source=api",
    locationRestrictions: ["Brazil"],
    timezoneRestrictions: [],
    excerpt: "<p>Support Azure and monitor production incidents</p>",
    expiryDate,
  };
  const source = new HimalayasAdapter(async (url) => {
    expect(new URL(String(url)).searchParams.get("country")).toBe("BR");
    return Response.json({ jobs: [
      listing,
      { ...listing, locationRestrictions: ["United States"] },
      { ...listing, expiryDate: 1 },
      { ...listing, timezoneRestrictions: [2] },
    ] });
  });
  const jobs = await source.fetchJobs({ keywords: "azure" });
  expect(jobs).toHaveLength(1);
  expect(jobs[0]).toMatchObject({
    source: "himalayas", sourceUrl: listing.applicationLink,
    externalId: listing.guid, summarySnippet: "Support Azure and monitor production incidents",
  });
  expect(await filterAndDeduplicateCandidates(jobs)).toHaveLength(1);
});

test("Jobicy mantém atribuição e só aceita localização remota elegível ao Brasil", async () => {
  const description = `${"Handle incident triage. ".repeat(60)}Monitor third-party alerts.`;
  const job = {
    id: 42,
    url: "https://jobicy.com/jobs/42-support",
    jobTitle: "Technical Support Engineer",
    companyName: "Remote Example",
    jobGeo: "United States, LATAM",
    jobDescription: `<p>${description}</p>`,
    pubDate: new Date().toISOString(),
    jobLevelSlugs: ["junior"],
  };
  const source = new JobicyAdapter(async () => Response.json({ jobs: [
    job,
    { ...job, id: 43, jobGeo: "United States" },
    { ...job, id: 44, jobGeo: "Argentina, Chile" },
    { ...job, id: 45, url: "https://example.com/jobs/45" },
    { ...job, id: 46, expiryDate: "2000-01-01T00:00:00Z" },
  ] }));
  const jobs = await source.fetchJobs({ keywords: "support" });
  expect(jobs).toHaveLength(1);
  expect(jobs[0]).toMatchObject({
    source: "jobicy", sourceUrl: job.url, seniority: "junior",
    summarySnippet: description.slice(0, 1200),
    sourceDescription: description,
  });
});
